import prisma from "@/lib/prisma";

export function findPublishedEvents(status, limit) {
  return prisma.event.findMany({
    // Store and admin product publishing can create Event records to support
    // ticket entitlements. Only organizer-created records have an organizer
    // identity, so keep product-backed entitlement records out of discovery.
    where: { status, ticketingEnabled: true, storeId: { not: null }, organizerName: { not: null } }, orderBy: { startsAt: "asc" }, take: limit,
    select: {
      id: true, title: true, slug: true, description: true, venue: true, category: true,
      heroImage: true, promoVideoUrl: true, organizerName: true, startsAt: true,
      latitude: true, longitude: true,
      product: { select: { images: true, category: true } },
      ticketTiers: { select: { id: true, name: true, description: true, benefits: true, price: true, capacity: true, soldCount: true, isActive: true, saleStartsAt: true, saleEndsAt: true }, where: { isActive: true } },
    },
  });
}

export function findPublishedEventBySlug(slug) {
  return prisma.event.findFirst({
    where: { slug, status: "PUBLISHED", ticketingEnabled: true, storeId: { not: null }, organizerName: { not: null } },
    include: {
      sessions: { orderBy: { startsAt: "asc" } },
      ticketTiers: { where: { isActive: true }, orderBy: { price: "asc" } },
      audition: { include: { slots: { where: { status: "OPEN" }, orderBy: { startsAt: "asc" } } } },
      product: { select: { id: true, images: true, category: true } },
      store: { select: { id: true, name: true, status: true, createdAt: true, _count: { select: { events: true } } } },
      _count: { select: { tickets: true, checkIns: true } },
    },
  });
}

export function recordEventView(id) { return prisma.event.update({ where: { id }, data: { viewCount: { increment: 1 } }, select: { id: true } }); }
export function recordCampaignClick(eventId, campaign) { return prisma.eventCampaign.updateMany({ where: { eventId, campaign, status: "ACTIVE" }, data: { clicks: { increment: 1 } } }); }

export async function findOrganizerWorkspace(userId) {
  const store = await prisma.store.findFirst({ where: { userId, status: "approved" }, select: { id: true, name: true, storeType: true } });
  if (!store) return null;
  const [events, orders, coupons] = await Promise.all([
    prisma.event.findMany({ where: { storeId: store.id }, orderBy: { startsAt: "desc" }, include: { sessions: { orderBy: { startsAt: "asc" } }, ticketTiers: true, tickets: { select: { price: true, status: true, createdAt: true, userId: true, customerLocation: true } }, checkIns: { select: { id: true } }, campaigns: true } }),
    prisma.order.findMany({ where: { storeId: store.id }, select: { id: true, total: true, isPaid: true, status: true, createdAt: true, coupon: true } }),
    prisma.coupon.findMany({ where: { storeId: store.id }, orderBy: { createdAt: "desc" } }),
  ]);
  return { store, events, orders, coupons };
}

export function createOrganizerCampaign(data) { return prisma.eventCampaign.create({ data }); }
export function createOrganizerCoupon(data) { return prisma.coupon.create({ data }); }
export function findOrganizerEvent(eventId, userId) { return prisma.event.findFirst({ where: { id: eventId, store: { userId } }, select: { id: true, storeId: true, productId: true, slug: true, title: true } }); }
export function findEventPreference(userId, eventId, storeId) { return Promise.all([prisma.savedEvent.findUnique({ where: { userId_eventId: { userId, eventId } }, select: { id: true, reminderAt: true } }), storeId ? prisma.organizerFollow.findUnique({ where: { userId_storeId: { userId, storeId } }, select: { id: true } }) : null]); }
export function saveEventPreference(userId, eventId, reminderAt) { return prisma.savedEvent.upsert({ where: { userId_eventId: { userId, eventId } }, update: { reminderAt, reminderSentAt: null }, create: { userId, eventId, reminderAt } }); }
export function removeEventPreference(userId, eventId) { return prisma.savedEvent.deleteMany({ where: { userId, eventId } }); }
export function followOrganizer(userId, storeId) { return prisma.organizerFollow.upsert({ where: { userId_storeId: { userId, storeId } }, update: {}, create: { userId, storeId } }); }
export function unfollowOrganizer(userId, storeId) { return prisma.organizerFollow.deleteMany({ where: { userId, storeId } }); }
export function updateOrganizerEvent(eventId, storeId, data) { return prisma.event.update({ where: { id: eventId, storeId }, data }); }
export function createOrganizerTier(data) { return prisma.eventTicketTier.create({ data }); }
export function updateOrganizerTier(id, eventId, data) { return prisma.eventTicketTier.update({ where: { id, eventId }, data }); }
export function removeOrganizerTier(id, eventId) { return prisma.eventTicketTier.update({ where: { id, eventId }, data: { isActive: false } }); }
export function deleteOrganizerEventRecord(eventId, storeId, productId) {
  return prisma.$transaction(async (tx) => {
    const [tickets, orderItems] = await Promise.all([
      tx.ticket.count({ where: { eventId } }),
      productId ? tx.orderItem.count({ where: { productId } }) : 0,
    ]);
    if (tickets > 0 || orderItems > 0) throw new Error("EVENT_HAS_ACTIVITY");
    await tx.event.delete({ where: { id: eventId, storeId } });
    if (productId) await tx.product.delete({ where: { id: productId, storeId } });
    return { id: eventId };
  });
}
export async function createOrganizerEventWithProduct(userId, data) {
  const store = await prisma.store.findFirst({ where: { userId, status: "approved" }, select: { id: true, name: true, status: true, storeType: true } });
  if (!store) throw new Error("ORGANIZER_STORE_REQUIRED");
  return prisma.$transaction(async (tx) => {
    const product = await tx.product.create({ data: { name: data.title, description: data.description, mrp: data.price, price: data.price, images: data.heroImage ? [data.heroImage] : [], videoPreviewUrl: data.promoVideoUrl, category: data.category, subCategory: "Events", type: "IN_PERSON_SESSION", isAvailable: true, eventDate: data.startsAt, maxCapacity: data.capacity, storeId: store.id, location: data.venue } });
    const event = await tx.event.create({ data: { productId: product.id, storeId: store.id, title: data.title, slug: data.slug, description: data.description, venue: data.venue, category: data.category, heroImage: data.heroImage, promoVideoUrl: data.promoVideoUrl, organizerName: store.name, organizerVerified: store.status === "approved", startsAt: data.startsAt, endsAt: data.endsAt, status: data.status, supportEmail: data.supportEmail, ageRestriction: data.ageRestriction, accessibility: data.accessibility, venueRules: data.venueRules, refundPolicy: data.refundPolicy, cancellationPolicy: data.cancellationPolicy, performers: data.performers, ticketingEnabled: true, allowCancellation: true, reminderEnabled: true, calendarIntegration: true } });
    const tier = await tx.eventTicketTier.create({ data: { eventId: event.id, name: data.tierName, description: data.tierDescription, benefits: data.tierBenefits, price: data.price, capacity: data.capacity, saleEndsAt: data.saleEndsAt, isActive: true } });
    return { event, tier, product };
  });
}

export function findEventBySlug(slug) { return prisma.event.findUnique({ where: { slug }, select: { id: true } }); }
export function insertEvent(data) { return prisma.event.create({ data, include: { sessions: true, ticketTiers: true } }); }
export function findEvent(id) { return prisma.event.findUnique({ where: { id }, select: { id: true } }); }
export function findRecentEvents() { return prisma.event.findMany({ take: 100, orderBy: { startsAt: "desc" }, select: { id: true, title: true, startsAt: true } }); }
export function findEventStaff(eventId) { return prisma.eventStaff.findMany({ where: { eventId }, include: { user: { select: { name: true, email: true } } } }); }
export function upsertEventStaff(eventId, userId, role) { return prisma.eventStaff.upsert({ where: { eventId_userId: { eventId, userId } }, update: { role, isActive: true }, create: { eventId, userId, role } }); }
export function disableEventStaff(id) { return prisma.eventStaff.updateMany({ where: { id }, data: { isActive: false } }); }
