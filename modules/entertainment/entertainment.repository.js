import prisma from "@/lib/prisma";

export function findPublishedEvents(status, limit) {
  return prisma.event.findMany({
    where: { status, ticketingEnabled: true }, orderBy: { startsAt: "asc" }, take: limit,
    include: {
      sessions: { select: { id: true, title: true, startsAt: true, endsAt: true, capacity: true } },
      ticketTiers: { select: { id: true, name: true, price: true, capacity: true, soldCount: true, isActive: true }, where: { isActive: true } },
      _count: { select: { tickets: true } },
    },
  });
}

export function findEventBySlug(slug) { return prisma.event.findUnique({ where: { slug }, select: { id: true } }); }
export function insertEvent(data) { return prisma.event.create({ data, include: { sessions: true, ticketTiers: true } }); }
export function findEvent(id) { return prisma.event.findUnique({ where: { id }, select: { id: true } }); }
export function findRecentEvents() { return prisma.event.findMany({ take: 100, orderBy: { startsAt: "desc" }, select: { id: true, title: true, startsAt: true } }); }
export function findEventStaff(eventId) { return prisma.eventStaff.findMany({ where: { eventId }, include: { user: { select: { name: true, email: true } } } }); }
export function upsertEventStaff(eventId, userId, role) { return prisma.eventStaff.upsert({ where: { eventId_userId: { eventId, userId } }, update: { role, isActive: true }, create: { eventId, userId, role } }); }
export function disableEventStaff(id) { return prisma.eventStaff.updateMany({ where: { id }, data: { isActive: false } }); }
