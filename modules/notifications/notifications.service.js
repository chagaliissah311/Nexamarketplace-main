import { findUser } from "@/modules/identity/index.js";
import { findNotificationRelationship, findNotifications, findRentalBookingContext, insertNotification } from "./notifications.repository.js";

export const NOTIFICATION_TYPES = Object.freeze([
  "ORDER_PLACED", "ORDER_COMPLETED", "ORDER_CANCELLED", "PAYOUT_SENT", "REVIEW_RECEIVED",
  "BOOKING_REQUESTED", "BOOKING_APPROVED", "BOOKING_REJECTED", "BOOKING_CONFIRMED", "BOOKING_CANCELLED",
  "CONTRIBUTOR_APPROVED", "CONTRIBUTOR_REJECTED", "CONTRIBUTION_APPROVED", "CONTRIBUTION_REJECTED",
]);

export async function sendNotification({ userId, type, title, body, message, isRead = false }) {
  if (!NOTIFICATION_TYPES.includes(type)) throw new Error(`Unsupported notification type: ${type}`);
  if (!await findUser(userId, { select: { id: true } })) throw new Error(`Notification recipient not found: ${userId}`);
  return insertNotification({ userId, type, title: title || type, body: body || message || "", read: isRead });
}

export function listNotifications(userId) { return findNotifications(userId); }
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
