import prisma, { withDbRetry } from "@/lib/prisma";

export function insertNotification(data) { return prisma.notification.create({ data }); }
export function findAdminNotificationRecipients() {
  const adminEmail = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  return prisma.user.findMany({
    where: {
      OR: [
        { role: "ADMIN" },
        ...(adminEmail ? [{ email: adminEmail }] : []),
      ],
    },
    select: { id: true },
    take: 100,
  });
}
export function findNotifications(userId, take = 50) {
  return withDbRetry(() => prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take }));
}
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
export function findNotificationRelationship(senderId, recipientId) {
  return prisma.conversation.findFirst({ where: { OR: [
    { buyerId: senderId, vendorId: recipientId },
    { buyerId: recipientId, vendorId: senderId },
  ] }, select: { id: true } });
}
export function findNotificationStore(storeId) { return prisma.store.findUnique({ where: { id: storeId }, select: { userId: true } }); }
