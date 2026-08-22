import prisma from "@/lib/prisma";
import { ensureAuthenticatedUser } from "@/lib/ensureAuthenticatedUser";

export async function createNotification({ userId, type, title, body, message, link, isRead = false }) {
  if (!userId) {
    throw new Error("Notification recipient userId is required");
  }

  let recipient = await prisma.user.findUnique({ where: { id: userId } });
  if (!recipient && process.env.CLERK_SECRET_KEY) {
    await ensureAuthenticatedUser(userId);
    recipient = await prisma.user.findUnique({ where: { id: userId } });
  }

  if (!recipient) {
    throw new Error(`Notification recipient not found: ${userId}`);
  }

  const validTypes = ["ORDER_PLACED", "ORDER_COMPLETED", "ORDER_CANCELLED", "PAYOUT_SENT", "REVIEW_RECEIVED", "BOOKING_REQUESTED", "BOOKING_APPROVED", "BOOKING_REJECTED", "BOOKING_CONFIRMED", "BOOKING_CANCELLED", "CONTRIBUTOR_APPROVED", "CONTRIBUTOR_REJECTED", "CONTRIBUTION_APPROVED", "CONTRIBUTION_REJECTED"];
  if (!type || !validTypes.includes(type)) throw new Error(`type must be one of: ${validTypes.join(", ")}`);

  return prisma.notification.create({
    data: {
      userId,
      type,
      title: title || type,
      body: body || message || '',
      message: message || body || '',
      link: link || null,
      isRead,
      read: isRead,
    },
  }).then(async (n) => {
    return n;
  });
}

export async function notifyRentalBookingCreated(orderId, buyerId, storeId) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      user: true,
      store: { include: { user: true } },
      orderItems: { include: { product: { select: { name: true } } } },
    },
  });
  if (!order) return;

  const productName = order.orderItems?.[0]?.product?.name || "property";
  const bookingDate = order.bookingSlots?.[0]?.startDate ? new Date(order.bookingSlots[0].startDate).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : null;

  await createNotification({
    userId: buyerId,
    type: "BOOKING_REQUESTED",
    title: "Booking Request Submitted",
    body: `Your viewing request for "${productName}"${bookingDate ? ` on ${bookingDate}` : ""} has been submitted and is awaiting landlord confirmation.`,
  });

  await createNotification({
    userId: order.store?.userId,
    type: "BOOKING_REQUESTED",
    title: "New Booking Request",
    body: `${order.user.name} wants to schedule a viewing for "${productName}"${bookingDate ? ` on ${bookingDate}` : ""}. Please review and approve or reject.`,
  });
}

export async function notifyRentalBookingDecided(orderId, buyerId, storeId, decidedByUserId, approved) {
  const type = approved ? "BOOKING_APPROVED" : "BOOKING_REJECTED";
  const title = approved ? "Booking Approved" : "Booking Rejected";
  const action = approved ? "has been approved" : "has been rejected";
  const message = approved
    ? "Your landlord has approved your viewing request. Please complete payment via the STK push sent to your phone."
    : "Your landlord was unable to accommodate your viewing request at this time.";

  await createNotification({ userId: buyerId, type, title, body: message });

  const store = await prisma.store.findUnique({ where: { id: storeId }, include: { user: true } });
  if (store) {
    const actor = await prisma.user.findUnique({ where: { id: decidedByUserId } });
    await createNotification({
      userId: store.userId,
      type,
      title: `Booking ${approved ? "Approved" : "Rejected"}`,
      body: `You ${approved ? "approved" : "rejected"} a viewing request from ${buyerId === store.userId ? "yourself" : (actor?.name || "a user")}.`,
    });
  }
}

export async function notifyRentalBookingCancelled(orderId, buyerId, storeId, cancelledByUserId, reason) {
  await createNotification({
    userId: buyerId,
    type: "BOOKING_CANCELLED",
    title: "Booking Cancelled",
    body: `Your viewing request has been cancelled${reason ? `: ${reason}` : ""}.`,
  });

  const store = await prisma.store.findUnique({ where: { id: storeId }, include: { user: true } });
  if (store) {
    await createNotification({
      userId: store.userId,
      type: "BOOKING_CANCELLED",
      title: "Booking Cancelled",
      body: `A viewing request was cancelled by ${cancelledByUserId === store.userId ? "you" : "the buyer"}${reason ? `: ${reason}` : ""}.`,
    });
  }
}

export async function getNotificationsByUserId(userId) {
  return prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
}
