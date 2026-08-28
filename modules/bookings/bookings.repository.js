import prisma from "@/lib/prisma";

export function findActiveViewing(userId, productId, excludeOrderId) {
  return prisma.order.findFirst({
    where: {
      userId,
      ...(excludeOrderId ? { id: { not: excludeOrderId } } : {}),
      status: { in: ["BOOKING_REQUESTED", "VIEWING_SCHEDULED", "VIEWING_COMPLETED", "CONFIRMED"] },
      orderItems: { some: { productId } },
    },
    include: { bookingSlots: true },
  });
}

export function createViewing(data) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.create({ data: data.order, include: { orderItems: true } });
    await tx.bookingSlot.create({ data: { ...data.slot, orderId: order.id } });
    return order;
  });
}
