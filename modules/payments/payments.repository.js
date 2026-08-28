import prisma from "@/lib/prisma";

export function findPesapalOrders(trackingId) {
  return prisma.order.findMany({
    where: { pesapalTrackingId: trackingId, paymentMethod: "PESAPAL" },
    include: { orderItems: true }, orderBy: { createdAt: "asc" },
  });
}

export function runPaymentTransaction(work) { return prisma.$transaction(work); }
