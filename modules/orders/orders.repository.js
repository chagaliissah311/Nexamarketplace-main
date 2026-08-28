import prisma from "@/lib/prisma";

export function findOrderById(id, options = {}) { return prisma.order.findUnique({ where: { id }, ...options }); }
export function updateOrder(id, data) { return prisma.order.update({ where: { id }, data }); }
export function runOrderTransaction(work) { return prisma.$transaction(work); }
export function findPurchasedProduct(userId, productId) {
  return prisma.orderItem.findFirst({
    where: { productId, order: { userId, status: { in: ["CONFIRMED", "COMPLETED"] } } },
    select: { id: true },
  });
}
