import prisma from '@/lib/prisma'

export function readEntertainmentAnalytics() {
  return Promise.all([
    prisma.event.findMany({ orderBy: { startsAt: 'asc' }, select: { id: true, title: true, venue: true, startsAt: true, status: true } }),
    prisma.ticket.findMany({ select: { eventId: true, price: true, bundleGroupId: true } }),
    prisma.eventCheckIn.findMany({ select: { eventId: true } }),
    prisma.eventWaitlistEntry.findMany({ select: { eventId: true, status: true } }),
    prisma.subscriptionPlan.findMany({ select: { id: true, name: true, slug: true, interval: true, price: true, subscriptions: { select: { id: true, status: true } } } }),
    prisma.orderBundle.findMany({ where: { status: { notIn: ["PENDING", "REFUNDED"] } }, select: { paidAmountCents: true } }),
  ])
}
