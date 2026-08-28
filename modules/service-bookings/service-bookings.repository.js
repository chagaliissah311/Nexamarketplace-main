import prisma from "@/lib/prisma";

export function listServiceBookings(userId, status) {
  return prisma.serviceBooking.findMany({ where: { OR: [{ buyerId: userId }, { sellerId: userId }], ...(status ? { status } : {}) }, take: 50, orderBy: { createdAt: "desc" }, include: {
    product: { select: { id: true, name: true, images: true } }, store: { select: { id: true, name: true } }, milestones: { orderBy: { createdAt: "asc" } },
  } });
}
export function findBookableService(id) { return prisma.product.findUnique({ where: { id }, include: { store: { select: { id: true, userId: true, isActive: true } } } }); }
export function upsertServiceBooking(idempotencyKey, data) { return prisma.serviceBooking.upsert({ where: { idempotencyKey }, update: {}, create: data }); }
export function transitionServiceBooking(id, currentStatus, data) {
  return prisma.$transaction(async (tx) => {
    const claimed = await tx.serviceBooking.updateMany({ where: { id, status: currentStatus }, data });
    if (!claimed.count) throw new Error("BOOKING_STATE_CHANGED");
    return tx.serviceBooking.findUnique({ where: { id } });
  });
}
export function findServiceBooking(id) { return prisma.serviceBooking.findUnique({ where: { id } }); }
