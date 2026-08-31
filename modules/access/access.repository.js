import prisma from "@/lib/prisma";

async function findUserSubscriptions(userId) {
  if (!prisma.userSubscription?.findMany) return [];
  try {
    return await prisma.userSubscription.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: { plan: { select: { id: true, name: true, slug: true, price: true, interval: true, trialDays: true } } },
    });
  } catch {
    return [];
  }
}

export function findUserAccess(userId) {
  return Promise.all([
    prisma.accessGrant.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, include: { product: { select: { id: true, name: true, type: true, images: true, downloadUrl: true, eventDate: true } } } }),
    prisma.ticket.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, include: { tier: { select: { name: true, description: true } }, order: { select: { id: true, mpesaReceipt: true, pesapalTrackingId: true, invoiceCode: true, isPaid: true } }, event: { select: { id: true, slug: true, title: true, venue: true, venueInstructions: true, startsAt: true, endsAt: true, status: true, cancellationPolicy: true, refundPolicy: true } } } }),
    findUserSubscriptions(userId),
  ]);
}
