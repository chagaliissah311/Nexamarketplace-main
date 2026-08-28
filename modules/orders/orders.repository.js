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

export function findOrderForCancellation(id) {
  return prisma.order.findUnique({
    where: { id },
    include: { store: { select: { userId: true, name: true } } },
  });
}

export function findPaidOrderDownload(id, userId) {
  return prisma.order.findFirst({
    where: { id, userId, isPaid: true },
    select: {
      id: true,
      orderItems: {
        select: { product: { select: { name: true, type: true, downloadUrl: true } } },
      },
    },
  });
}

export function findOrderForPayment(id, userId) {
  return prisma.order.findFirst({
    where: { id, userId },
    select: {
      id: true, total: true, isPaid: true, status: true, paymentMethod: true,
      paymentPhone: true, mpesaPhone: true,
      orderItems: { select: { product: { select: { category: true } } } },
    },
  });
}
