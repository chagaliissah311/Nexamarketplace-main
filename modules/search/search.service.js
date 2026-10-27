import prisma from "@/lib/prisma";
import { publicProductWhere } from "@/lib/publicProductVisibility";

function termGroups(terms, fields) {
  return terms.map((term) => ({
    OR: fields.map((field) => ({ [field]: { contains: term, mode: "insensitive" } })),
  }));
}

export async function searchMarketplaceRecords({
  query,
  terms,
  location,
  category,
  type,
  price,
  available,
  storeName,
  eventSearch,
  shouldSearchOthers,
}) {
  const productBase = {
    isAvailable: available ? true : undefined,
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
  return { products, rentals, stores, events, campaigns, contributions, courseUnits };
}
