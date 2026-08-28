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
