import { findUser } from "@/modules/identity/index.js";
import { findAdminNotificationRecipients, findNotificationRelationship, findNotifications, findNotificationStore, findRentalBookingContext, insertNotification } from "./notifications.repository.js";
import logger from "@/lib/logger";

export const NOTIFICATION_TYPES = Object.freeze([
  "ORDER_PLACED", "ORDER_COMPLETED", "ORDER_CANCELLED", "PAYOUT_SENT", "REVIEW_RECEIVED",
  "BOOKING_REQUESTED", "BOOKING_APPROVED", "BOOKING_REJECTED", "BOOKING_CONFIRMED", "BOOKING_CANCELLED",
  "CONTRIBUTOR_APPROVED", "CONTRIBUTOR_REJECTED", "CONTRIBUTION_APPROVED", "CONTRIBUTION_REJECTED",
  "MESSAGE_RECEIVED", "GUEST_TICKET_RECOVERY_REQUESTED",
]);

export async function sendNotification({ userId, type, title, body, message, link, isRead = false }) {
  // Links are currently delivered by web push; accept the field here to preserve
  // the shared notification-call contract until notifications store deep links.
  void link;
  if (!NOTIFICATION_TYPES.includes(type)) throw new Error(`Unsupported notification type: ${type}`);
  if (!await findUser(userId, { select: { id: true } })) throw new Error(`Notification recipient not found: ${userId}`);
  return insertNotification({ userId, type, title: title || type, body: body || message || "", read: isRead });
}

export function listNotifications(userId) { return findNotifications(userId); }
export async function notifyAdminsOfGuestTicketRecovery(email) {
  const admins = await findAdminNotificationRecipients();
  const notifications = await Promise.allSettled(admins.map(({ id }) => sendNotification({
    userId: id,
    type: "GUEST_TICKET_RECOVERY_REQUESTED",
    title: "Guest ticket recovery requested",
    body: `${email} requested access to recover guest event tickets.`,
  })));
  notifications.forEach((result, index) => {
    if (result.status === "rejected") {
      logger.error({ err: result.reason, adminId: admins[index]?.id }, "Failed to notify admin about guest ticket recovery");
    }
  });
  return { notifiedCount: notifications.filter((result) => result.status === "fulfilled").length };
}
export async function canSendNotification(senderId, recipientId) {
  if (senderId === recipientId) return { allowed: false, reason: "SELF" };
  if (!await findUser(recipientId, { select: { id: true } })) return { allowed: false, reason: "NOT_FOUND" };
  return { allowed: Boolean(await findNotificationRelationship(senderId, recipientId)), reason: "NO_RELATIONSHIP" };
}

export async function notifyRentalBookingCreated(orderId, buyerId) {
  const order = await findRentalBookingContext(orderId);
  if (!order) return;
  const productName = order.orderItems?.[0]?.product?.name || "property";
  const date = order.bookingSlots?.[0]?.startDate
    ? new Date(order.bookingSlots[0].startDate).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric", year: "numeric" })
    : null;
  await Promise.all([
    sendNotification({ userId: buyerId, type: "BOOKING_REQUESTED", title: "Booking Request Submitted", body: `Your viewing request for "${productName}"${date ? ` on ${date}` : ""} has been submitted and is awaiting landlord confirmation.` }),
    sendNotification({ userId: order.store.userId, type: "BOOKING_REQUESTED", title: "New Booking Request", body: `${order.user.name || "A buyer"} wants to schedule a viewing for "${productName}"${date ? ` on ${date}` : ""}. Please review and approve or reject.` }),
  ]);
}

export async function notifyRentalBookingDecided(orderId, buyerId, storeId, decidedByUserId, approved) {
  const type = approved ? "BOOKING_APPROVED" : "BOOKING_REJECTED";
  await sendNotification({ userId: buyerId, type, title: approved ? "Booking Approved" : "Booking Rejected", body: approved ? "Your landlord approved your viewing request. Please complete payment." : "Your landlord could not accommodate your viewing request." });
  const [store, actor] = await Promise.all([findNotificationStore(storeId), findUser(decidedByUserId, { select: { name: true } })]);
  if (store) await sendNotification({ userId: store.userId, type, title: approved ? "Booking Approved" : "Booking Rejected", body: `You ${approved ? "approved" : "rejected"} a viewing request from ${actor?.name || "a user"}.` });
}

export async function notifyRentalBookingCancelled(orderId, buyerId, storeId, cancelledByUserId, reason) {
  await sendNotification({ userId: buyerId, type: "BOOKING_CANCELLED", title: "Booking Cancelled", body: `Your viewing request has been cancelled${reason ? `: ${reason}` : ""}.` });
  const store = await findNotificationStore(storeId);
  if (store) await sendNotification({ userId: store.userId, type: "BOOKING_CANCELLED", title: "Booking Cancelled", body: `A viewing request was cancelled by ${cancelledByUserId === store.userId ? "you" : "the buyer"}${reason ? `: ${reason}` : ""}.` });
}
