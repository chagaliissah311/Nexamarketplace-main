import prisma from "@/lib/prisma";

export function findPublishedEvents(status, limit) {
  return prisma.event.findMany({
    where: { status, ticketingEnabled: true }, orderBy: { startsAt: "asc" }, take: limit,
    include: {
      sessions: { select: { id: true, title: true, startsAt: true, endsAt: true, capacity: true } },
      product: { select: { images: true, category: true } },
      store: { select: { id: true, name: true, status: true, createdAt: true, _count: { select: { events: true } } } },
      ticketTiers: { select: { id: true, name: true, description: true, benefits: true, price: true, capacity: true, soldCount: true, isActive: true, saleStartsAt: true, saleEndsAt: true }, where: { isActive: true } },
      _count: { select: { tickets: true } },
    },
  });
}

export function findPublishedEventBySlug(slug) {
  return prisma.event.findFirst({
    where: { slug, status: "PUBLISHED", ticketingEnabled: true },
    include: {
      sessions: { orderBy: { startsAt: "asc" } },
      ticketTiers: { where: { isActive: true }, orderBy: { price: "asc" } },
      product: { select: { id: true, images: true, category: true } },
      store: { select: { id: true, name: true, status: true, createdAt: true, _count: { select: { events: true } } } },
      _count: { select: { tickets: true, checkIns: true } },
    },
  });
}

export function recordEventView(id) { return prisma.event.update({ where: { id }, data: { viewCount: { increment: 1 } }, select: { id: true } }); }
export function recordCampaignClick(eventId, campaign) { return prisma.eventCampaign.updateMany({ where: { eventId, campaign, status: "ACTIVE" }, data: { clicks: { increment: 1 } } }); }

export async function findOrganizerWorkspace(userId) {
  const store = await prisma.store.findUnique({ where: { userId }, select: { id: true, name: true } });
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
export function findOrganizerEvent(eventId, userId) { return prisma.event.findFirst({ where: { id: eventId, store: { userId } }, select: { id: true, storeId: true, slug: true, title: true } }); }
export function findEventPreference(userId, eventId, storeId) { return Promise.all([prisma.savedEvent.findUnique({ where: { userId_eventId: { userId, eventId } }, select: { id: true, reminderAt: true } }), storeId ? prisma.organizerFollow.findUnique({ where: { userId_storeId: { userId, storeId } }, select: { id: true } }) : null]); }
export function saveEventPreference(userId, eventId, reminderAt) { return prisma.savedEvent.upsert({ where: { userId_eventId: { userId, eventId } }, update: { reminderAt, reminderSentAt: null }, create: { userId, eventId, reminderAt } }); }
export function removeEventPreference(userId, eventId) { return prisma.savedEvent.deleteMany({ where: { userId, eventId } }); }
export function followOrganizer(userId, storeId) { return prisma.organizerFollow.upsert({ where: { userId_storeId: { userId, storeId } }, update: {}, create: { userId, storeId } }); }
export function unfollowOrganizer(userId, storeId) { return prisma.organizerFollow.deleteMany({ where: { userId, storeId } }); }
export function updateOrganizerEvent(eventId, storeId, data) { return prisma.event.update({ where: { id: eventId, storeId }, data }); }
export function createOrganizerTier(data) { return prisma.eventTicketTier.create({ data }); }
export function updateOrganizerTier(id, eventId, data) { return prisma.eventTicketTier.update({ where: { id, eventId }, data }); }
export function removeOrganizerTier(id, eventId) { return prisma.eventTicketTier.update({ where: { id, eventId }, data: { isActive: false } }); }

export function findEventBySlug(slug) { return prisma.event.findUnique({ where: { slug }, select: { id: true } }); }
export function insertEvent(data) { return prisma.event.create({ data, include: { sessions: true, ticketTiers: true } }); }
export function findEvent(id) { return prisma.event.findUnique({ where: { id }, select: { id: true } }); }
export function findRecentEvents() { return prisma.event.findMany({ take: 100, orderBy: { startsAt: "desc" }, select: { id: true, title: true, startsAt: true } }); }
export function findEventStaff(eventId) { return prisma.eventStaff.findMany({ where: { eventId }, include: { user: { select: { name: true, email: true } } } }); }
export function upsertEventStaff(eventId, userId, role) { return prisma.eventStaff.upsert({ where: { eventId_userId: { eventId, userId } }, update: { role, isActive: true }, create: { eventId, userId, role } }); }
export function disableEventStaff(id) { return prisma.eventStaff.updateMany({ where: { id }, data: { isActive: false } }); }
