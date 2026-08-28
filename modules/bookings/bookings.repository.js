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
export function findOwnedProductAvailability(productId, userId) {
  return prisma.product.findFirst({
    where: { id: productId, store: { userId } },
    include: { bookingSlots: { orderBy: { startDate: "asc" } } },
  });
}

export function setOwnedProductAvailability(productId, userId, date, isBusy) {
  return prisma.$transaction(async (tx) => {
    const product = await tx.product.findFirst({ where: { id: productId, store: { userId } }, select: { id: true } });
    if (!product) return { reason: "NOT_FOUND" };
    const endDate = new Date(date.getTime() + 24 * 60 * 60 * 1000);
    const [marker, booking] = await Promise.all([
      tx.bookingSlot.findFirst({ where: { productId, note: "availability:busy", startDate: { lte: date }, endDate: { gt: date } } }),
      tx.bookingSlot.findFirst({ where: { productId, note: { not: "availability:busy" }, startDate: { lte: date }, endDate: { gt: date } } }),
    ]);
    if (booking && isBusy) return { reason: "BOOKED" };
    if (!isBusy) {
      if (marker) await tx.bookingSlot.delete({ where: { id: marker.id } });
      return { removed: true };
    }
    if (marker) {
      await tx.bookingSlot.update({ where: { id: marker.id }, data: { startDate: date, endDate } });
      return { updated: true };
    }
    await tx.bookingSlot.create({ data: { productId, buyerId: userId, startDate: date, endDate, note: "availability:busy", status: "PENDING" } });
    return { created: true };
  });
}
export function findProductBookingSlots(productId) { return prisma.bookingSlot.findMany({ where: { productId }, orderBy: { startDate: "asc" } }); }
