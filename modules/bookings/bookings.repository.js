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
    const conflict = await tx.bookingSlot.findFirst({
      where: {
        productId: data.slot.productId,
        OR: [
          { note: "availability:busy" },
          { status: { in: ["PENDING", "CONFIRMED"] } },
        ],
        startDate: { lt: data.slot.endDate },
        endDate: { gt: data.slot.startDate },
      },
      select: { id: true },
    });
    if (conflict) throw new Error("CONFLICT");

    const order = await tx.order.create({ data: data.order, include: { orderItems: true } });
    await tx.bookingSlot.create({ data: { ...data.slot, orderId: order.id } });
    return order;
  }, { isolationLevel: "Serializable" }).catch((error) => {
    if (error?.code === "P2034") throw new Error("CONFLICT");
    throw error;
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

export function findUpcomingRentalSlots(productId, now = new Date()) {
  return prisma.bookingSlot.findMany({
    where: { productId, status: { in: ["PENDING", "CONFIRMED"] }, startDate: { gte: now } },
    orderBy: { startDate: "asc" },
    include: { product: { select: { name: true, images: true } } },
  });
}

export function createRentalSlot(data) {
  return prisma.$transaction(async (tx) => {
    const conflict = await tx.bookingSlot.findFirst({
      where: {
        productId: data.productId,
        OR: [
          { note: "availability:busy", startDate: { lt: data.endDate }, endDate: { gt: data.startDate } },
          {
            status: { in: ["PENDING", "CONFIRMED"] },
            OR: [
              { startDate: { lt: data.endDate }, endDate: { gt: data.startDate } },
              { startDate: { gte: data.startDate, lt: data.endDate } },
              { endDate: { gt: data.startDate, lte: data.endDate } },
            ],
          },
        ],
      },
    });
    if (conflict) throw new Error("CONFLICT");
    return tx.bookingSlot.create({
      data,
      include: { product: { select: { name: true, images: true, location: true } } },
    });
  }, { isolationLevel: "Serializable" });
}
