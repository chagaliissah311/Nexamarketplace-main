import { findBookableService, findServiceBooking, listServiceBookings, transitionServiceBooking, upsertServiceBooking } from "./service-bookings.repository.js";

const transitions = { INQUIRY: ["QUOTED", "CANCELLED"], QUOTED: ["ACCEPTED", "CANCELLED"], ACCEPTED: ["DEPOSIT_PENDING", "CANCELLED"], DEPOSIT_PENDING: ["CONFIRMED", "CANCELLED"], CONFIRMED: ["IN_PROGRESS", "CANCELLED"], IN_PROGRESS: ["DELIVERED", "DISPUTED"], DELIVERED: ["COMPLETED", "DISPUTED"], COMPLETED: [], CANCELLED: [], DISPUTED: [] };
const clean = (value, max = 2000) => typeof value === "string" ? value.trim().slice(0, max) : "";

export async function getServiceBookings(userId, status) {
  const rows = await listServiceBookings(userId, status?.toUpperCase());
  return rows.map((booking) => ({ ...booking, viewerRole: booking.buyerId === userId ? "BUYER" : "SELLER" }));
}
export async function createServiceBooking(userId, input) {
  const productId = clean(input.productId, 100); const idempotencyKey = clean(input.idempotencyKey, 120);
  if (!productId || !idempotencyKey) throw new Error("BOOKING_INPUT_REQUIRED");
  const product = await findBookableService(productId);
  if (!product?.store?.isActive || product.category === "KENYAN_RENTAL_HOUSES" || product.type !== "IN_PERSON_SESSION" || !product.isCustomService) throw new Error("SERVICE_UNAVAILABLE");
  if (product.store.userId === userId) throw new Error("OWN_SERVICE");
  const eventDate = input.eventDate ? new Date(input.eventDate) : null;
  if (eventDate && (Number.isNaN(eventDate.getTime()) || eventDate <= new Date())) throw new Error("INVALID_EVENT_DATE");
  return upsertServiceBooking(idempotencyKey, { productId, storeId: product.store.id, buyerId: userId, sellerId: product.store.userId, eventDate, durationMinutes: input.durationMinutes ? Math.min(10080, Math.max(30, Number(input.durationMinutes))) : null, location: clean(input.location, 300) || null, requirements: clean(input.requirements) || null, cancellationPolicy: "Cancellation terms must be accepted before deposit payment.", idempotencyKey });
}
export async function updateServiceBooking(userId, input) {
  const booking = await findServiceBooking(clean(input.bookingId, 100));
  if (!booking) throw new Error("BOOKING_NOT_FOUND");
  if (![booking.buyerId, booking.sellerId].includes(userId)) throw new Error("FORBIDDEN");
  const next = clean(input.status, 40).toUpperCase();
  if (!transitions[booking.status]?.includes(next)) throw new Error("INVALID_TRANSITION");
  if (["QUOTED", "DEPOSIT_PENDING", "IN_PROGRESS", "DELIVERED"].includes(next) && booking.sellerId !== userId) throw new Error("SELLER_REQUIRED");
  if (["ACCEPTED", "COMPLETED"].includes(next) && booking.buyerId !== userId) throw new Error("BUYER_REQUIRED");
  const quotedAmount = input.quotedAmount == null ? undefined : Number(input.quotedAmount);
  if (next === "QUOTED" && (!Number.isFinite(quotedAmount) || quotedAmount <= 0)) throw new Error("INVALID_QUOTE");
  return transitionServiceBooking(booking.id, booking.status, { status: next, ...(quotedAmount !== undefined ? { quotedAmount } : {}), ...(next === "ACCEPTED" ? { acceptedAt: new Date() } : {}), ...(next === "COMPLETED" ? { completedAt: new Date() } : {}) });
}
