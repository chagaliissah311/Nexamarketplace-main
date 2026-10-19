import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { publicProductWhere } from "@/lib/publicProductVisibility";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/search" });
export const dynamic = "force-dynamic";

const STOP_WORDS = new Set(["a", "an", "and", "around", "at", "audition", "auditions", "campaign", "campaigns", "course", "courses", "event", "events", "for", "find", "fundraiser", "fundraisers", "fundraising", "hire", "i", "in", "learning", "listing", "listings", "looking", "material", "materials", "me", "near", "of", "please", "product", "products", "rental", "rentals", "search", "service", "services", "show", "store", "stores", "study", "the", "to", "want", "within"]);
const CATEGORIES = new Set(["FASHION", "HOME_AND_LIVING", "ART_AND_DESIGN", "DRAMA_AND_THEATER", "MUSIC", "DANCE", "FILM_AND_MEDIA", "LIVE_ENTERTAINMENT", "COACHING_AND_MASTERCLASSES", "KENYAN_RENTAL_HOUSES", "FASHION_AND_BEAUTY", "ART_AND_CULTURE", "COMEDY"]);
const TYPES = new Set(["DIGITAL_DOWNLOAD", "LIVE_STREAM_EVENT", "IN_PERSON_SESSION", "SUBSCRIPTION"]);
const clean = (value, max = 100) => String(value || "").trim().slice(0, max);

function parseSearch(query) {
  const locationMatch = query.match(/\b(?:around|near|in|at|within)\s+([\p{L}0-9][\p{L}0-9\s,.'-]*)$/iu);
  const location = locationMatch?.[1]?.trim() || "";
  const searchText = locationMatch ? query.slice(0, locationMatch.index) : query;
  const terms = searchText
    .toLocaleLowerCase()
    .split(/[^\p{L}0-9]+/u)
    .filter((term) => term.length > 1 && !STOP_WORDS.has(term))
    .map((term) => term === "djs" ? "dj"
      : term.endsWith("ies") && term.length > 4 ? `${term.slice(0, -3)}y`
        : term.endsWith("s") && term.length > 3 && !term.endsWith("ss") ? term.slice(0, -1)
          : term)
    .slice(0, 5);
  return { location, terms };
}

function termGroups(terms, fields) {
  return terms.map((term) => ({
    OR: fields.map((field) => ({ [field]: { contains: term, mode: "insensitive" } })),
  }));
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const query = clean(searchParams.get("q") || searchParams.get("search"));
  const parsed = parseSearch(query);
  const location = /^eldore$/i.test(parsed.location) ? "Eldoret" : parsed.location;
  const { terms } = parsed;
  const eventSearch = /\b(?:events?|auditions?)\b/i.test(query);
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "global";

  if (query.length < 2) {
    return NextResponse.json({
      query,
      location,
      results: { products: [], rentals: [], stores: [], events: [], fundraisers: [], learning: [] },
      total: 0,
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  }

  try {
    const limit = await checkRateLimit(`global-search:${ip}`, 90, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many searches. Try again shortly." }, {
        status: 429,
        headers: { "Retry-After": String(retryAfterSeconds) },
      });
    }

    const requestedCategory = clean(searchParams.get("category"), 64).toUpperCase();
    const requestedType = clean(searchParams.get("type"), 40).toUpperCase();
    const category = CATEGORIES.has(requestedCategory) ? requestedCategory : "";
    const type = TYPES.has(requestedType) ? requestedType : "";
    const rawMin = Number(searchParams.get("priceMin"));
    const rawMax = Number(searchParams.get("priceMax"));
    const price = {};
    if (searchParams.has("priceMin") && Number.isFinite(rawMin) && rawMin >= 0) price.gte = rawMin;
    if (searchParams.has("priceMax") && Number.isFinite(rawMax) && rawMax >= 0) price.lte = rawMax;
    const storeName = clean(searchParams.get("storeName"), 80);
    const productBase = {
      isAvailable: searchParams.get("available") === "true" ? true : undefined,
      archivedAt: null,
      store: { is: { isActive: true, status: "approved", ...(storeName ? { name: { contains: storeName, mode: "insensitive" } } : {}) } },
    };
    const categoryFilter = category ? { category } : {};
    const typeFilter = type ? { type } : {};
    const priceFilter = Object.keys(price).length ? { price } : {};
    const productTerms = termGroups(terms, ["name", "description", "subCategory", "location"]);
    const productLocation = location ? [{
      OR: [
        { location: { contains: location, mode: "insensitive" } },
        { store: { is: { town: { contains: location, mode: "insensitive" } } } },
        { store: { is: { city: { contains: location, mode: "insensitive" } } } },
        { store: { is: { subCounty: { contains: location, mode: "insensitive" } } } },
      ],
    }] : [];
    const generalProductsWhere = {
      ...productBase,
      ...categoryFilter,
      ...typeFilter,
      ...priceFilter,
      NOT: [...(publicProductWhere.NOT || []), { category: "KENYAN_RENTAL_HOUSES" }],
      ...(productTerms.length || productLocation.length ? { AND: [...productTerms, ...productLocation] } : {}),
    };
    const rentalWhere = {
      ...productBase,
      category: "KENYAN_RENTAL_HOUSES",
      ...priceFilter,
      ...(type ? { type } : {}),
      ...(productTerms.length || productLocation.length ? { AND: [...productTerms, ...productLocation] } : {}),
    };

    const shouldSearchOthers = Boolean(query);
    const storeAnd = [];
    if (terms.length) {
      storeAnd.push({
        OR: [
          ...terms.flatMap((term) => [
            { name: { contains: term, mode: "insensitive" } },
            { description: { contains: term, mode: "insensitive" } },
            { town: { contains: term, mode: "insensitive" } },
            { city: { contains: term, mode: "insensitive" } },
            { subCounty: { contains: term, mode: "insensitive" } },
          ]),
          { products: { some: { AND: termGroups(terms, ["name", "description", "subCategory"]) } } },
        ],
      });
    }
    if (location) {
      storeAnd.push({ OR: [
        { town: { contains: location, mode: "insensitive" } },
        { city: { contains: location, mode: "insensitive" } },
        { subCounty: { contains: location, mode: "insensitive" } },
        { address: { contains: location, mode: "insensitive" } },
      ] });
    }
    const storeWhere = {
      isActive: true,
      status: "approved",
      ...(storeAnd.length ? { AND: storeAnd } : {}),
    };

    const productSelect = {
      id: true, name: true, description: true, price: true, images: true, isAvailable: true,
      category: true, type: true, location: true,
      store: { select: { id: true, name: true, username: true, town: true, city: true } },
    };
    const [products, rentals, stores, events, campaigns, contributions, courseUnits] = await Promise.all([
      category === "KENYAN_RENTAL_HOUSES" || eventSearch ? [] : prisma.product.findMany({ where: generalProductsWhere, select: productSelect, orderBy: { createdAt: "desc" }, take: 12 }),
      (category && category !== "KENYAN_RENTAL_HOUSES") || eventSearch ? [] : prisma.product.findMany({ where: rentalWhere, select: productSelect, orderBy: { createdAt: "desc" }, take: 8 }),
      shouldSearchOthers && !eventSearch ? prisma.store.findMany({
        where: storeWhere,
        select: { id: true, name: true, username: true, description: true, logo: true, town: true, city: true, subCounty: true },
        orderBy: { name: "asc" }, take: 8,
      }) : [],
      shouldSearchOthers && (terms.length || location || eventSearch) ? prisma.event.findMany({
        where: {
          status: "PUBLISHED", ticketingEnabled: true, storeId: { not: null }, organizerName: { not: null }, startsAt: { gte: new Date() },
          store: { is: { isActive: true, status: "approved" } },
          ...( /\bauditions?\b/i.test(query) ? { audition: { is: { status: "OPEN" } } } : {}),
          ...(terms.length ? { AND: termGroups(terms, ["title", "description", "venue", "category", "organizerName"]) } : {}),
          ...(location ? { venue: { contains: location, mode: "insensitive" } } : {}),
        },
        select: {
          id: true, title: true, slug: true, description: true, venue: true, category: true, heroImage: true, startsAt: true,
          store: { select: { id: true, name: true, username: true, logo: true, town: true, city: true, subCounty: true } },
          audition: { select: { status: true, auditionVenue: true } },
        },
        orderBy: { startsAt: "asc" }, take: 8,
      }) : [],
      shouldSearchOthers && !eventSearch && terms.length ? prisma.campaign.findMany({
        where: {
          status: "active",
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
          AND: termGroups(terms, ["title", "summary", "story", "slug"]),
        },
        select: { id: true, title: true, slug: true, summary: true, coverImageUrl: true, goalAmountCents: true, category: { select: { name: true } } },
        orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }], take: 6,
      }) : [],
      shouldSearchOthers && !eventSearch && terms.length ? prisma.contribution.findMany({
        where: {
          status: "APPROVED", isArchived: false,
          AND: termGroups(terms, ["title", "description", "courseCode", "courseName", "institution"]),
        },
        select: { id: true, title: true, description: true, courseCode: true, courseName: true, institution: true, isFree: true },
        orderBy: { createdAt: "desc" }, take: 5,
      }) : [],
      shouldSearchOthers && !eventSearch && terms.length ? prisma.courseUnit.findMany({
        where: {
          AND: terms.map((term) => ({
            OR: [
              { title: { contains: term, mode: "insensitive" } },
              { description: { contains: term, mode: "insensitive" } },
              { course: { is: { title: { contains: term, mode: "insensitive" } } } },
              { course: { is: { institution: { is: { name: { contains: term, mode: "insensitive" } } } } } },
            ],
          })),
        },
        select: { id: true, title: true, description: true, course: { select: { title: true, institution: { select: { name: true } } } } },
        orderBy: { createdAt: "desc" }, take: 5,
      }) : [],
    ]);

    const eventStores = events.map((event) => event.store).filter(Boolean);
    const allStores = [...new Map([...stores, ...eventStores].map((store) => [store.id, store])).values()];
    const results = {
      products: products.map((item) => ({ ...item, kind: "listing" })),
      rentals: rentals.map((item) => ({ ...item, kind: "rental" })),
      stores: allStores,
      events: events.map((event) => ({ ...event, audition: Boolean(event.audition && event.audition.status === "OPEN") })),
      fundraisers: campaigns.map((campaign) => ({ ...campaign, goalAmountCents: campaign.goalAmountCents.toString() })),
      learning: [
        ...contributions.map((item) => ({ ...item, source: "Study material", course: item.courseCode || item.courseName, institution: item.institution })),
        ...courseUnits.map((item) => ({ ...item, source: "Course unit", course: item.course?.title, institution: item.course?.institution?.name })),
      ],
    };
    const total = Object.values(results).reduce((sum, items) => sum + items.length, 0);
    return NextResponse.json({ query, location, results, total }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    log.error({ err: error }, "Global search failed");
    return NextResponse.json({ error: "Search is temporarily unavailable." }, { status: 500 });
  }
}
