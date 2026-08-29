import prisma from "@/lib/prisma";

export function findPesapalOrders(trackingId) {
  return prisma.order.findMany({
    where: { pesapalTrackingId: trackingId, paymentMethod: "PESAPAL" },
    include: { orderItems: true }, orderBy: { createdAt: "asc" },
  });
}

export function runPaymentTransaction(work) { return prisma.$transaction(work); }
export function findPaymentOrders(ids) { return prisma.order.findMany({ where: { id: { in: ids } }, select: { id: true, userId: true, total: true, isPaid: true } }); }
export function findPaymentVotes(ids) { return prisma.vote.findMany({ where: { id: { in: ids } }, select: { id: true, userId: true, totalPrice: true, paymentStatus: true, paymentExpiresAt: true } }); }
export function findProcessingVotes(userId, now) { return prisma.vote.findMany({ where: { userId, paymentStatus: "PROCESSING", checkoutRequestId: { not: null }, paymentExpiresAt: { gte: now } }, select: { id: true, checkoutRequestId: true, phoneNumber: true, totalPrice: true, paymentStatus: true } }); }
export function claimVotePayment(id, userId, now) { return prisma.vote.updateMany({ where: { id, userId, paymentStatus: "PENDING", paymentExpiresAt: { gt: now } }, data: { paymentStatus: "PROCESSING" } }); }
export function releaseVotePayment(id) { return prisma.vote.updateMany({ where: { id, paymentStatus: "PROCESSING", checkoutRequestId: null }, data: { paymentStatus: "PENDING" } }); }
export function attachStkCheckout(orderIds, voteIds, checkoutRequestId, phone) {
  return prisma.$transaction(async (tx) => {
    if (orderIds.length) await tx.order.updateMany({ where: { id: { in: orderIds } }, data: { checkoutRequestId, mpesaPhone: phone } });
    if (voteIds.length) await tx.vote.updateMany({ where: { id: { in: voteIds }, paymentStatus: "PROCESSING" }, data: { checkoutRequestId } });
  });
}
