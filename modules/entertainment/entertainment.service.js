import { randomUUID } from "crypto";
import prisma from "@/lib/prisma";
import { parseEventDateTimeLocal } from "@/lib/eventDateTime";
import { sendTicketEmail } from "@/lib/ticketEmail";
import { createTicketQrCode } from "@/lib/ticketQr";
import { buildAccessMetadata } from "./purchase-experience.js";
import { allocateBundlePassPrices, GROUP_BUNDLE_ISSUED_PASSES, summarizeGroupBundles } from "@/modules/orders/group-bundle.js";
import { findUser } from "@/modules/identity";
import { cancelOrganizerEventRecord, createOrganizerCampaign, createOrganizerCoupon, createOrganizerEventWithProduct, createOrganizerTier, deleteOrganizerEventRecord, disableEventStaff, findEvent, findEventBySlug, findEventPreference, findEventStaff, findOrganizerEvent, findOrganizerTier, findOrganizerWorkspace, findPublishedEventBySlug, findPublishedEvents, findRecentEvents, followOrganizer, insertEvent, recordCampaignClick, recordEventView, removeEventPreference, removeOrganizerTier, saveEventPreference, unfollowOrganizer, updateOrganizerEvent, updateOrganizerTier, upsertEventStaff } from "./entertainment.repository.js";

export function listEvents({ status = "PUBLISHED", limit = 20 } = {}) {
  return findPublishedEvents(status, Math.min(50, Math.max(1, Number(limit) || 20)));
}

export async function getPublicEvent(slug, campaign) {
  const event = await findPublishedEventBySlug(String(slug || "").trim());
  if (!event) return null;
  await Promise.allSettled([recordEventView(event.id), campaign ? recordCampaignClick(event.id, String(campaign).slice(0, 100)) : Promise.resolve()]);
  return event;
}

export async function getOrganizerDashboard(userId) {
  const workspace = await findOrganizerWorkspace(userId);
  if (!workspace) return { store: null, events: [], coupons: [], analytics: { salesByDay: [], salesByHour: [], customerLocations: [], funnel: [] }, summary: { views: 0, ticketsSold: 0, revenue: 0, conversion: 0, checkIns: 0, noShows: 0, refunds: 0, failedPayments: 0, returningAttendees: 0 } };
  const views = workspace.events.reduce((sum, event) => sum + event.viewCount, 0);
  const tickets = workspace.events.flatMap((event) => event.tickets);
  const reportableTickets = tickets.filter((ticket) =>
    (ticket.paymentStatus == null || ticket.paymentStatus === "PAID") && !ticket.bundleGroupId
  );
  const groupBundles = summarizeGroupBundles(workspace.orders, tickets);
  const serializableOrders = workspace.orders.map((order) => ({
    ...order,
    orderItems: (order.orderItems || []).map((item) => ({
      ...item,
      bundles: (item.bundles || []).map((bundle) => ({ ...bundle, paidAmountCents: Number(bundle.paidAmountCents) })),
    })),
  }));
  const bundleGroupsByTier = new Map();
  for (const order of serializableOrders) {
    if (!order.isPaid) continue;
    for (const item of order.orderItems || []) {
      const bundles = (item.bundles || []).filter((bundle) => bundle.status !== "PENDING" && bundle.status !== "REFUNDED");
      if (!bundles.length || !item.ticketTierId) continue;
      const current = bundleGroupsByTier.get(item.ticketTierId) || { bundleCount: 0, revenue: 0 };
      current.bundleCount += bundles.length;
      current.revenue += bundles.reduce((sum, bundle) => sum + Number(bundle.paidAmountCents || 0), 0) / 100;
      bundleGroupsByTier.set(item.ticketTierId, current);
    }
  }
  const ticketsSold = reportableTickets.length + groupBundles.passesIssued;
  const revenue = reportableTickets.reduce((sum, ticket) => sum + Number(ticket.price), 0) + groupBundles.revenue;
  const buyerCounts = reportableTickets.reduce((counts, ticket) => counts.set(ticket.userId, (counts.get(ticket.userId) || 0) + 1), new Map());
  const checkIns = workspace.events.reduce((sum, event) => sum + event.checkIns.length, 0);
  const group = (items, label) => Object.entries(items.reduce((result, item) => { const key = label(item); result[key] = (result[key] || 0) + 1; return result; }, {})).map(([name, value]) => ({ name, value })).sort((a, b) => a.name.localeCompare(b.name));
  const paidOrders = workspace.orders.filter((order) => order.isPaid).length;
  return { ...workspace, orders: serializableOrders, bundleGroupsByTier: Object.fromEntries(bundleGroupsByTier), analytics: { salesByDay: group(reportableTickets, (ticket) => new Date(ticket.createdAt).toISOString().slice(0, 10)), salesByHour: group(reportableTickets, (ticket) => `${String(new Date(ticket.createdAt).getHours()).padStart(2, "0")}:00`), customerLocations: group(reportableTickets.filter((ticket) => ticket.customerLocation), (ticket) => ticket.customerLocation), funnel: [{ name: "Views", value: views }, { name: "Checkouts", value: workspace.orders.length }, { name: "Purchases", value: paidOrders }, { name: "Tickets", value: ticketsSold }] }, summary: { views, ticketsSold, revenue, groupBundles, conversion: views ? Math.round((ticketsSold / views) * 1000) / 10 : 0, checkIns, noShows: Math.max(ticketsSold - checkIns, 0), refunds: workspace.orders.filter((order) => order.status === "REFUNDED").length, failedPayments: workspace.orders.filter((order) => !order.isPaid && ["CANCELLED", "EXPIRED", "REQUIRES_REVIEW"].includes(order.status)).length, returningAttendees: [...buyerCounts.values()].filter((count) => count > 1).length } };
}

export async function addOrganizerCampaign(userId, input) {
  const event = await findOrganizerEvent(String(input.eventId || ""), userId);
  if (!event) throw new Error("EVENT_FORBIDDEN");
  const campaign = String(input.campaign || "").trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  if (!campaign) throw new Error("CAMPAIGN_REQUIRED");
  const scheduledAt = input.scheduledAt ? new Date(input.scheduledAt) : null;
  return createOrganizerCampaign({ eventId: event.id, name: String(input.name || campaign).slice(0, 100), source: String(input.source || "organic").slice(0, 50), medium: String(input.medium || "event-promotion").slice(0, 50), campaign, scheduledAt, status: scheduledAt ? "SCHEDULED" : "ACTIVE" });
}

export async function addOrganizerPromoCode(userId, input) {
  const event = await findOrganizerEvent(String(input.eventId || ""), userId);
  if (!event) throw new Error("EVENT_FORBIDDEN");
  const code = String(input.code || "").trim().toUpperCase();
  const discount = Number(input.discount);
  if (!/^[A-Z0-9_-]{3,24}$/.test(code) || !Number.isFinite(discount) || discount <= 0 || discount > 100) throw new Error("INVALID_PROMO");
  return createOrganizerCoupon({ code, description: String(input.description || `${event.title} promotion`), discount, forNewUser: false, forMember: false, isPublic: true, expiresAt: new Date(input.expiresAt), storeId: event.storeId, eventId: event.id });
}

export async function createOrganizerEvent(userId, input) {
  const title = cleanText(input.title, 160);
  const description = cleanText(input.description, 10000);
  const venue = cleanText(input.venue, 500);
  const startsAt = parseEventDateTimeLocal(input.startsAt);
  const endsAt = input.endsAt ? parseEventDateTimeLocal(input.endsAt) : null;
  const price = Number(input.price);
  const capacity = Number(input.capacity);
  if (!title || !description || !venue || Number.isNaN(startsAt.getTime()) || startsAt <= new Date() || (endsAt && (Number.isNaN(endsAt.getTime()) || endsAt <= startsAt))) throw new Error("INVALID_EVENT_DETAILS");
  if (!Number.isFinite(price) || price < 0 || !Number.isInteger(capacity) || capacity < 1) throw new Error("INVALID_TICKET_DETAILS");
  const allowedCategories = new Set(["DRAMA_AND_THEATER", "MUSIC", "DANCE", "FILM_AND_MEDIA", "LIVE_ENTERTAINMENT", "COACHING_AND_MASTERCLASSES", "FASHION_AND_BEAUTY", "ART_AND_CULTURE", "COMEDY"]);
  const category = allowedCategories.has(input.category) ? input.category : "LIVE_ENTERTAINMENT";
  const baseSlug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 55) || "event";
  let slug = baseSlug;
  if (await findEventBySlug(slug)) slug = `${baseSlug}-${Math.random().toString(36).slice(2, 7)}`;
  return createOrganizerEventWithProduct(userId, { title, slug, description, venue, category, startsAt, endsAt, price, capacity, heroImage: cleanText(input.heroImage, 2000), promoVideoUrl: cleanText(input.promoVideoUrl, 2000), supportEmail: cleanText(input.supportEmail, 320), ageRestriction: cleanText(input.ageRestriction, 500), accessibility: cleanText(input.accessibility, 2000), venueRules: cleanText(input.venueRules, 2000), refundPolicy: cleanText(input.refundPolicy, 2000) || "Refunds are available up to 48 hours before the event.", cancellationPolicy: cleanText(input.cancellationPolicy, 2000) || "Cancellation requests close 48 hours before the event.", performers: Array.isArray(input.performers) ? input.performers.map((item) => cleanText(item, 120)).filter(Boolean).slice(0, 50) : [], tierName: cleanText(input.tierName, 80) || "Regular", tierDescription: cleanText(input.tierDescription, 500) || "General event admission", tierBenefits: Array.isArray(input.tierBenefits) ? input.tierBenefits.map((item) => cleanText(item, 120)).filter(Boolean) : [], saleEndsAt: input.saleEndsAt ? new Date(input.saleEndsAt) : startsAt, status: input.publishNow === false ? "DRAFT" : "PUBLISHED" });
}

export async function deleteOrganizerEvent(userId, eventId) {
  const event = await findOrganizerEvent(String(eventId || ""), userId);
  if (!event) throw new Error("EVENT_FORBIDDEN");
  if (event.archivedAt) return { id: event.id, archived: true, alreadyArchived: true };
  return deleteOrganizerEventRecord(event.id, event.storeId, event.productId, userId);
}

export async function cancelOrganizerEvent(userId, eventId, reason) {
  const event = await findOrganizerEvent(String(eventId || ""), userId);
  if (!event) throw new Error("EVENT_FORBIDDEN");
  const cancellationReason = cleanText(reason, 500) || "Organizer cancelled event";
  return cancelOrganizerEventRecord(event.id, event.storeId, userId, cancellationReason);
}

export async function getEventPreferences(userId, eventId, storeId) {
  const [saved, followed] = await findEventPreference(userId, eventId, storeId);
  return { saved: Boolean(saved), reminderAt: saved?.reminderAt || null, followed: Boolean(followed) };
}

export async function changeEventPreference(userId, input) {
  if (input.action === "save") {
    const event = await findEvent(input.eventId);
    if (!event) throw new Error("EVENT_NOT_FOUND");
    const reminderAt = input.reminderAt ? new Date(input.reminderAt) : null;
    return saveEventPreference(userId, input.eventId, reminderAt);
  }
  if (input.action === "unsave") return removeEventPreference(userId, input.eventId);
  if (input.action === "follow" && input.storeId) return followOrganizer(userId, input.storeId);
  if (input.action === "unfollow" && input.storeId) return unfollowOrganizer(userId, input.storeId);
  throw new Error("INVALID_PREFERENCE_ACTION");
}

const cleanText = (value, length = 2000) => value == null ? null : String(value).trim().slice(0, length) || null;
export async function editOrganizerEvent(userId, eventId, input) {
  const event = await findOrganizerEvent(eventId, userId);
  if (!event) throw new Error("EVENT_FORBIDDEN");
  const data = {};
  for (const field of ["title", "description", "venue", "category", "heroImage", "promoVideoUrl", "organizerName", "ageRestriction", "accessibility", "venueRules", "venueInstructions", "supportEmail", "refundPolicy", "cancellationPolicy"]) if (field in input) data[field] = cleanText(input[field], field === "description" ? 10000 : 2000);
  if (Array.isArray(input.performers)) data.performers = input.performers.map((item) => cleanText(item, 120)).filter(Boolean).slice(0, 50);
  for (const field of ["startsAt", "endsAt"]) if (input[field]) { const value = parseEventDateTimeLocal(input[field]); if (Number.isNaN(value.getTime())) throw new Error("INVALID_EVENT_DATE"); data[field] = value; }
  return updateOrganizerEvent(event.id, event.storeId, event.productId, data);
}

export async function manageOrganizerTier(userId, input) {
  const event = await findOrganizerEvent(String(input.eventId || ""), userId);
  if (!event) throw new Error("EVENT_FORBIDDEN");
  if (input.action === "delete") return removeOrganizerTier(String(input.tierId || ""), event.id);
  const price = Number(input.price); const capacity = input.capacity === "" || input.capacity == null ? null : Number(input.capacity);
  const isGroupBundle = input.isGroupBundle === true;
  if (input.tierId) {
    const existingTier = await findOrganizerTier(String(input.tierId), event.id);
    if (!existingTier) throw new Error("EVENT_FORBIDDEN");
    if (Boolean(existingTier.isGroupBundle) !== isGroupBundle) throw new Error("TICKET_TIER_TYPE_IMMUTABLE");
  }
  if ((!isGroupBundle && !String(input.name || "").trim()) || !Number.isFinite(price) || price < (isGroupBundle ? Number.EPSILON : 0) || (capacity != null && (!Number.isInteger(capacity) || capacity < 0))) throw new Error("INVALID_TIER");
  const data = {
    name: isGroupBundle ? "Group Bundle - Buy 4 Get 1 Free" : cleanText(input.name, 80),
    description: isGroupBundle ? "One bundle includes 5 event passes; pay for 4." : cleanText(input.description, 500),
    benefits: Array.isArray(input.benefits) ? input.benefits.map((item) => cleanText(item, 120)).filter(Boolean) : [],
    price,
    capacity,
    saleStartsAt: input.saleStartsAt ? new Date(input.saleStartsAt) : null,
    saleEndsAt: input.saleEndsAt ? new Date(input.saleEndsAt) : null,
    isActive: isGroupBundle ? input.isActive === true : true,
    isGroupBundle,
    bundlePaidPasses: isGroupBundle ? 4 : null,
    bundleIssuedPasses: isGroupBundle ? 5 : null,
    bundleMaxPerOrder: isGroupBundle ? 5 : null,
  };
  return input.tierId ? updateOrganizerTier(input.tierId, event.id, data) : createOrganizerTier({ ...data, eventId: event.id });
}

export async function getEventStaffAdministration(eventId) {
  const [events, staff] = await Promise.all([findRecentEvents(), eventId ? findEventStaff(eventId) : []]);
  return { events, staff };
}

export async function assignEventStaff(eventId, userId, role) {
  const [event, user] = await Promise.all([findEvent(eventId), findUser(userId, { select: { id: true } })]);
  if (!event || !user) return null;
  return upsertEventStaff(eventId, userId, role);
}

export async function deactivateEventStaff(id) {
  const result = await disableEventStaff(id);
  return result.count > 0;
}

export async function createStandaloneEvent(data) {
  const title = String(data?.title || "").trim();
  const slug = String(data?.slug || "").trim();
  const startsAt = new Date(data?.startsAt);
  if (!title || !slug || Number.isNaN(startsAt.getTime())) throw new Error("title, slug, and valid startsAt are required");
  if (await findEventBySlug(slug)) throw new Error("EVENT_SLUG_EXISTS");
  const endsAt = data?.endsAt ? new Date(data.endsAt) : null;
  if (endsAt && (Number.isNaN(endsAt.getTime()) || endsAt <= startsAt)) throw new Error("endsAt must be after startsAt");
  return insertEvent({
    title, slug, startsAt, endsAt,
    description: data.description || null, venue: data.venue || null,
    status: data.eventStatus || "DRAFT", ticketingEnabled: data.ticketingEnabled ?? true,
  });
}

export async function createEventForProduct(product, extra = {}, db = prisma) {
  if (!product?.id) return null;

  const normalizedTitle = (extra.title || product.name || "Entertainment Event").trim();
  const tierName = extra.ticketTierName || "Standard Admission";
  const tierPrice = extra.ticketTierPrice ?? product.price ?? 0;
  const tierCapacity = extra.ticketTierCapacity ?? product.maxCapacity ?? null;
  const slug = `${normalizedTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 56)}-${product.id.slice(0, 6)}`;
  const startsAt = extra.startsAt || product.eventDate || new Date();
  const endsAt = extra.endsAt || (product.eventDate ? new Date(new Date(product.eventDate).getTime() + 2 * 60 * 60 * 1000) : null);

  const existing = await db.event.findFirst({ where: { productId: product.id } });
  if (existing) {
    return db.event.update({
      where: { id: existing.id },
      data: {
        title: normalizedTitle,
        slug: existing.slug || slug,
        description: extra.description || product.description || existing.description,
        venue: extra.venue || existing.venue,
        startsAt: new Date(startsAt),
        endsAt: endsAt ? new Date(endsAt) : null,
        ticketingEnabled: extra.ticketingEnabled ?? true,
        allowWaitlist: extra.allowWaitlist ?? true,
        allowCancellation: extra.allowCancellation ?? true,
        cancellationPolicy: extra.cancellationPolicy || existing.cancellationPolicy,
        refundPolicy: extra.refundPolicy || existing.refundPolicy,
        reminderEnabled: extra.reminderEnabled ?? true,
        calendarIntegration: extra.calendarIntegration ?? true,
      },
    });
  }

  const event = await db.event.create({
    data: {
      productId: product.id,
      storeId: product.storeId || null,
      title: normalizedTitle,
      slug,
      description: extra.description || product.description || null,
      venue: extra.venue || null,
      startsAt: new Date(startsAt),
      endsAt: endsAt ? new Date(endsAt) : null,
      status: "PUBLISHED",
      ticketingEnabled: extra.ticketingEnabled ?? true,
      allowWaitlist: extra.allowWaitlist ?? true,
      allowCancellation: extra.allowCancellation ?? true,
      cancellationPolicy: extra.cancellationPolicy || "Refunds available up to 24 hours before the event.",
      refundPolicy: extra.refundPolicy || "Tickets are refundable before the event starts if canceled within 24 hours.",
      reminderEnabled: extra.reminderEnabled ?? true,
      calendarIntegration: extra.calendarIntegration ?? true,
      checkInMode: "qr",
    },
  });

  await db.eventTicketTier.create({
    data: {
      eventId: event.id,
      name: tierName,
      description: extra.ticketTierDescription || "General admission",
      price: Number(tierPrice) || 0,
      capacity: tierCapacity ?? null,
      isActive: true,
    },
  });

  return event;
}

export async function createPurchaseEntitlements({ userId, orderId, product, quantity = 1, ticketTierId = null, attendeeData = null, bundles = [], db = prisma, capacityReserved = false, sendEmail = true }) {
  if (!product?.id || !orderId) return [];

  const metadata = buildAccessMetadata(product, quantity);
  const created = [];

  if (product.type === "IN_PERSON_SESSION" || product.type === "LIVE_STREAM_EVENT") {
    const event = await createEventForProduct(product, {
      title: product.name,
      venue: product.location || null,
      startsAt: product.eventDate || new Date(),
      description: product.description,
      ticketingEnabled: true,
      allowWaitlist: product.maxCapacity ? true : false,
      allowCancellation: true,
      cancellationPolicy: "Refunds available up to 24 hours before the event.",
      refundPolicy: "Ticket exchanges are allowed before the event starts.",
      reminderEnabled: true,
      calendarIntegration: true,
    }, db);

    if (event) {
      // Honor the purchased tier even if its sales have since been disabled.
      let tier = ticketTierId ? await db.eventTicketTier.findFirst({ where: { id: ticketTierId, eventId: event.id } }) : await db.eventTicketTier.findFirst({ where: { eventId: event.id, name: "Standard Admission" } });
      if (ticketTierId && !tier) throw new Error("Purchased ticket tier could not be found");
      if (!tier) {
        tier = await db.eventTicketTier.create({
          data: {
            eventId: event.id,
            name: "Standard Admission",
            description: "General admission entry",
            price: product.price,
            capacity: product.maxCapacity ?? null,
          },
        });
      }

      if (tier.isGroupBundle) {
        if (!Array.isArray(bundles) || bundles.length !== quantity) throw new Error("GROUP_BUNDLE_RECORDS_MISSING");
        const buyer = await findUser(userId, { select: { id: true, name: true, email: true } }).catch(() => null);
        const issued = [];
        for (const bundle of bundles) {
          if (bundle.status !== "PAID" && bundle.status !== "ISSUED") throw new Error("GROUP_BUNDLE_NOT_PAID");
          const existingTickets = await db.ticket.findMany({
            where: { bundleGroupId: bundle.bundleGroupId },
            orderBy: { bundleIndex: "asc" },
          });
          if (existingTickets.length === GROUP_BUNDLE_ISSUED_PASSES) {
            issued.push(...existingTickets);
            continue;
          }
          if (existingTickets.length > 0) throw new Error("GROUP_BUNDLE_PARTIAL_ISSUANCE");

          const passPrices = allocateBundlePassPrices(bundle.paidAmountCents);
          for (let index = 0; index < GROUP_BUNDLE_ISSUED_PASSES; index += 1) {
            const ticketCode = randomUUID().replaceAll("-", "").toUpperCase();
            const qrCode = await createTicketQrCode(ticketCode);
            const ticket = await db.ticket.create({
              data: {
                eventId: event.id,
                tierId: tier.id,
                orderId,
                userId,
                ticketCode,
                price: (passPrices[index] / 100).toFixed(2),
                seatLabel: null,
                qrCode,
                attendeeName: attendeeData?.name || buyer?.name || "Guest",
                attendeeEmail: attendeeData?.email || buyer?.email || null,
                customerLocation: attendeeData?.location ? String(attendeeData.location).trim().slice(0, 120) : null,
                status: "ACTIVE",
                bundleGroupId: bundle.bundleGroupId,
                bundleIndex: index + 1,
                isBundleFreePass: index === GROUP_BUNDLE_ISSUED_PASSES - 1,
              },
            });
            issued.push(ticket);
            if (db.eventAuditLog?.create) {
              await db.eventAuditLog.create({
                data: {
                  eventId: event.id,
                  ticketId: ticket.id,
                  actorId: userId,
                  action: "TICKET_ISSUED",
                  details: { orderId, tier: tier.name, bundleGroupId: bundle.bundleGroupId, bundleIndex: index + 1 },
                },
              });
            }
          }
          if (!capacityReserved && db.eventTicketTier.update) {
            await db.eventTicketTier.update({ where: { id: tier.id }, data: { soldCount: { increment: GROUP_BUNDLE_ISSUED_PASSES } } });
          }
          await db.orderBundle.update({ where: { id: bundle.id }, data: { status: "ISSUED" } });
        }
        return issued;
      }

      const existingTickets = await db.ticket.findMany({
        // OrderItem is unique per order/product. Count legacy mistiered tickets
        // too, so access repair cannot issue extra entry codes for that purchase.
        where: { eventId: event.id, orderId },
        select: { id: true, ticketCode: true, status: true },
        orderBy: { createdAt: "asc" },
      });
      if (existingTickets.length >= quantity) {
        return existingTickets;
      }

      const remainingToCreate = quantity - existingTickets.length;
      const maxCapacity = Number(product.maxCapacity || 0);
      const sold = await db.ticket.count({ where: { eventId: event.id } });
      const available = maxCapacity > 0 ? maxCapacity - sold : Number.MAX_SAFE_INTEGER;
      if (maxCapacity > 0 && available < remainingToCreate) {
        await db.eventWaitlistEntry.create({
          data: {
            eventId: event.id,
            userId,
            email: attendeeData?.email || "waitlist@local.invalid",
            status: "WAITING",
          },
        });
        return existingTickets;
      }

      let buyer = null;
      try { buyer = await findUser(userId, { select: { id: true, name: true, email: true } }); }
      catch { buyer = null; }

      for (let index = 0; index < remainingToCreate; index += 1) {
        const ticketCode = randomUUID().replaceAll("-", "").toUpperCase();
        const qrCode = await createTicketQrCode(ticketCode);
        const ticket = await db.ticket.create({
          data: {
            eventId: event.id,
            tierId: tier.id,
            orderId,
            userId,
            ticketCode,
            price: tier.price ?? product.price,
            seatLabel: null,
            qrCode,
            attendeeName: attendeeData?.name || buyer?.name || null,
            attendeeEmail: attendeeData?.email || buyer?.email || null,
            customerLocation: attendeeData?.location ? String(attendeeData.location).trim().slice(0, 120) : null,
            status: "ACTIVE",
          },
        });
        created.push(ticket);

        if (!capacityReserved && db.eventTicketTier.update) await db.eventTicketTier.update({ where: { id: tier.id }, data: { soldCount: { increment: 1 } } });
        if (db.eventAuditLog?.create) await db.eventAuditLog.create({ data: { eventId: event.id, ticketId: ticket.id, actorId: userId, action: "TICKET_ISSUED", details: { orderId, tier: tier.name } } });

        if (sendEmail && (attendeeData?.email || buyer?.email)) {
          try {
            await sendTicketEmail({
              to: attendeeData?.email || buyer.email,
              attendeeName: attendeeData?.name || buyer.name || "Guest",
              eventTitle: event.title || product.name || "Event ticket",
              ticketCode: ticket.ticketCode,
              ticketTier: tier.name || "Standard Admission",
              eventDate: event.startsAt ? new Date(event.startsAt).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" }) : product.eventDate ? new Date(product.eventDate).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" }) : "To be confirmed",
              venue: event.venue || product.location || "Venue to be confirmed",
              qrCodeUrl: ticket.qrCode || qrCode,
              receiptUrl: userId ? `${process.env.NEXT_PUBLIC_BASE_URL || "https://nexaafriqa.com"}/access?ticket=${ticket.ticketCode}` : `${process.env.NEXT_PUBLIC_BASE_URL || "https://nexaafriqa.com"}/guest/tickets`,
              ticketAccessUrl: userId ? `${process.env.NEXT_PUBLIC_BASE_URL || "https://nexaafriqa.com"}/access?ticket=${ticket.ticketCode}` : `${process.env.NEXT_PUBLIC_BASE_URL || "https://nexaafriqa.com"}/guest/tickets`,
              guestCheckout: !userId,
              event,
            });
          } catch (error) {
            if (db.eventAuditLog?.create) await db.eventAuditLog.create({ data: { eventId: event.id, ticketId: ticket.id, actorId: userId, action: "TICKET_EMAIL_FAILED", details: { message: String(error?.message || "Delivery failed").slice(0, 300) } } });
          }
        }
      }
      return [...existingTickets, ...created];
    }
  }

  if (product.type === "SUBSCRIPTION") {
    if (!product.storeId) {
      return created;
    }

    const store = await prisma.store.findUnique({ where: { id: product.storeId }, select: { id: true } });
    if (!store) {
      return created;
    }

    const planSlug = `${(product.name || "subscription").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}-${product.id.slice(0, 6)}`;
    let plan = await prisma.subscriptionPlan.findFirst({ where: { slug: planSlug } });
    if (!plan) {
      plan = await prisma.subscriptionPlan.create({
        data: {
          storeId: store.id,
          name: product.name || "Premium Access",
          slug: planSlug,
          description: product.description || "Subscription access",
          price: product.price,
          currency: "KES",
          interval: "month",
          trialDays: 7,
          renewalMode: "auto",
          isActive: true,
        },
      });
    }

    await prisma.userSubscription.create({
      data: {
        userId,
        planId: plan.id,
        status: "ACTIVE",
        startsAt: new Date(),
        endsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        trialEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        renewalCount: 0,
      },
    });
  }

  await prisma.accessGrant.create({
    data: {
      userId,
      productId: product.id,
      entitlementType: metadata.entitlementType,
      grantKey: randomUUID(),
      expiresAt: metadata.expiresAt || null,
      accessLimit: metadata.accessLimit || 1,
      unlockedAt: new Date(),
    },
  });

  return created;
}
