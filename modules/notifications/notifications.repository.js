import prisma from "@/lib/prisma";

export function insertNotification(data) { return prisma.notification.create({ data }); }
export function findNotifications(userId, take = 50) { return prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take }); }
export function findRentalBookingContext(orderId) {
  return prisma.order.findUnique({
    where: { id: orderId },
    include: {
      user: { select: { name: true } },
      store: { select: { userId: true } },
      orderItems: { include: { product: { select: { name: true } } } },
      bookingSlots: { select: { startDate: true } },
    },
  });
}
