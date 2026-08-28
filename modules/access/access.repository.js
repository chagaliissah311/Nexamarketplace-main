import prisma from "@/lib/prisma";

export function findUserAccess(userId) {
  return Promise.all([
    prisma.accessGrant.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, include: { product: { select: { id: true, name: true, type: true, images: true, downloadUrl: true, eventDate: true } } } }),
    prisma.ticket.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, include: { event: { select: { id: true, title: true, venue: true, startsAt: true, status: true, cancellationPolicy: true, refundPolicy: true } } } }),
    prisma.userSubscription.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, include: { plan: { select: { id: true, name: true, slug: true, price: true, interval: true, trialDays: true } } } }),
  ]);
}
