import { randomUUID } from "node:crypto";
import { getPayHeroTransactionStatus, initiatePayHeroPayment, validatePayHeroPayment } from "@/lib/payhero";
import { failServiceBookingPayment, failServiceBookingPaymentByReference, findBookableService, findServiceBooking, findServiceBookingForPayment, findServiceBookingPaymentByReferences, listRecentServiceBookingPaymentResolutions, listServiceBookingPaymentReviews, listServiceBookings, reserveServiceBookingPayment, resolveServiceBookingPaymentReview, saveServiceBookingProviderReference, settleServiceBookingPayment, transitionServiceBooking, upsertServiceBooking } from "./service-bookings.repository.js";

const transitions = { INQUIRY: ["QUOTED", "CANCELLED"], QUOTED: ["ACCEPTED", "CANCELLED"], ACCEPTED: ["DEPOSIT_PENDING", "CANCELLED"], DEPOSIT_PENDING: ["CANCELLED"], CONFIRMED: ["IN_PROGRESS", "DISPUTED"], IN_PROGRESS: ["DELIVERED", "DISPUTED"], DELIVERED: ["BALANCE_PENDING", "DISPUTED"], BALANCE_PENDING: ["DISPUTED"], COMPLETED: [], CANCELLED: [], DISPUTED: [] };
const clean = (value, max = 2000) => typeof value === "string" ? value.trim().slice(0, max) : "";

export async function getServiceBookings(userId, status) {
  const rows = await listServiceBookings(userId, status?.toUpperCase());
  return rows.map((booking) => ({ ...booking, viewerRole: booking.buyerId === userId ? "BUYER" : "SELLER" }));
}
export async function createServiceBooking(userId, input) {
  const productId = clean(input.productId, 100); const idempotencyKey = clean(input.idempotencyKey, 120);
  if (!productId || !idempotencyKey) throw new Error("BOOKING_INPUT_REQUIRED");
  const product = await findBookableService(productId);
  if (!product?.isAvailable || !product?.store?.isActive || product.category === "KENYAN_RENTAL_HOUSES" || product.type !== "IN_PERSON_SESSION" || !product.isCustomService) throw new Error("SERVICE_UNAVAILABLE");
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
  if (["ACCEPTED", "BALANCE_PENDING"].includes(next) && booking.buyerId !== userId) throw new Error("BUYER_REQUIRED");
  const quotedAmount = input.quotedAmount == null ? undefined : Number(input.quotedAmount);
  if (next === "QUOTED" && (!Number.isInteger(quotedAmount) || quotedAmount < 20 || quotedAmount > 99999999)) throw new Error("INVALID_QUOTE");
  if (next === "DEPOSIT_PENDING" && (!booking.quotedAmount || !booking.depositAmount)) throw new Error("QUOTE_REQUIRED");
  return transitionServiceBooking(booking.id, booking.status, {
    status: next === "ACCEPTED" ? "DEPOSIT_PENDING" : next,
    ...(next === "QUOTED" ? { quotedAmount, depositAmount: Math.ceil(quotedAmount / 2) } : {}),
    ...(next === "ACCEPTED" ? { acceptedAt: new Date() } : {}),
    ...(next === "BALANCE_PENDING" ? { workAcceptedAt: new Date() } : {}),
  });
}

export async function initiateServiceBookingPayment(userId, bookingId, type, paymentPhone, origin) {
  const booking = await findServiceBookingForPayment(bookingId);
  if (!booking) throw new Error("BOOKING_NOT_FOUND");
  if (booking.buyerId !== userId) throw new Error("FORBIDDEN");
  const installment = String(type || "").toUpperCase();
  if (!["DEPOSIT", "BALANCE"].includes(installment)) throw new Error("INVALID_INSTALLMENT");
  const expectedStatus = installment === "DEPOSIT" ? "DEPOSIT_PENDING" : "BALANCE_PENDING";
  if (booking.status !== expectedStatus) throw new Error("PAYMENT_NOT_DUE");
  const amount = installment === "DEPOSIT" ? Number(booking.depositAmount) : Number(booking.quotedAmount) - Number(booking.depositAmount);
  if (!Number.isInteger(amount) || amount < 10) throw new Error("INVALID_PAYMENT_AMOUNT");
  validatePayHeroPayment({ amount, phone: paymentPhone });
  const reference = `SBP-${randomUUID()}`;
  const now = new Date();
  const { payment } = await reserveServiceBookingPayment({ bookingId, buyerId: userId, type: installment, reference, now });
  try {
    const callbackUrl = process.env.PAYHERO_CALLBACK_URL?.trim() || `${origin}/api/payhero/callback`;
    const provider = await initiatePayHeroPayment({ amount, phone: paymentPhone, reference, callbackUrl, customerName: booking.buyer?.email });
    await saveServiceBookingProviderReference(payment.id, provider.reference);
    return { reference: provider.reference || reference, amount, type: installment };
  } catch (error) {
    // A timeout may still have sent an STK push: do not enable a second charge.
    if (error.paymentRejected) await failServiceBookingPayment(payment.id, reference);
    throw error;
  }
}

export function settleServiceBookingPaymentCallback(references, amount, receipt, phone) {
  return settleServiceBookingPayment(references, amount, receipt, phone);
}

export function failServiceBookingPaymentCallback(references) {
  return failServiceBookingPaymentByReference(references);
}

export async function reconcileServiceBookingPaymentCallback(references) {
  const payment = await findServiceBookingPaymentByReferences(references);
  if (!payment) return null;
  if (payment.status === "COMPLETED") return { settled: false, alreadyPaid: true };
  const providerReference = payment.providerReference || references.find((reference) => typeof reference === "string" && !reference.startsWith("SBP-"));
  if (!providerReference) return { settled: false, status: "PENDING", needsSupport: true };
  let payload;
  try { payload = await getPayHeroTransactionStatus(providerReference); }
  catch (error) {
    if (error.status === 404) return { settled: false, status: "PENDING" };
    throw error;
  }
  const result = payload?.response || payload?.data || payload;
  const status = String(result?.Status || result?.status || "").toUpperCase();
  const externalReference = result?.ExternalReference || result?.external_reference;
  if (externalReference && externalReference !== payment.payheroReference) throw new Error("PAYMENT_REFERENCE_MISMATCH");
  // Recover a response lost to a network timeout only when the authenticated
  // provider lookup explicitly binds it to this booking attempt.
  if (!payment.providerReference) {
    if (externalReference !== payment.payheroReference) throw new Error("PAYMENT_REFERENCE_MISMATCH");
    await saveServiceBookingProviderReference(payment.id, providerReference);
  }
  if (["FAILED", "CANCELLED"].includes(status)) {
    await failServiceBookingPayment(payment.id, payment.payheroReference);
    return { settled: false, status: "FAILED" };
  }
  if (!["SUCCESS", "SUCCESSFUL", "COMPLETED"].includes(status)) return { settled: false, status: "PENDING" };
  return settleServiceBookingPayment([payment.payheroReference], result.Amount ?? result.amount, result.MpesaReceiptNumber || result.provider_reference, result.Phone || result.phone_number);
}

export async function refreshServiceBookingPayment(userId, bookingId) {
  const booking = await findServiceBookingForPayment(bookingId);
  if (!booking) throw new Error("BOOKING_NOT_FOUND");
  if (booking.buyerId !== userId) throw new Error("FORBIDDEN");
  const pending = booking.payments.filter((payment) => payment.status === "PROCESSING");
  return Promise.all(pending.map((payment) => reconcileServiceBookingPaymentCallback([payment.payheroReference])));
}

export function getServiceBookingPaymentReviews(limit) {
  return listServiceBookingPaymentReviews(limit);
}

export function getRecentServiceBookingPaymentResolutions(limit) {
  return listRecentServiceBookingPaymentResolutions(limit);
}

export function resolveServiceBookingPayment({ paymentId, adminId, action, note, refundReference }) {
  const cleanPaymentId = clean(paymentId, 100);
  const cleanAdminId = clean(adminId, 100);
  const cleanAction = clean(action, 40).toUpperCase();
  const cleanNote = clean(note, 2000);
  const cleanRefundReference = clean(refundReference, 160);
  if (!cleanPaymentId || !cleanAdminId || !cleanNote || cleanNote.length < 8) throw new Error("REVIEW_FIELDS_REQUIRED");
  if (!["CREDIT_SELLER", "REFUND_CONFIRMED"].includes(cleanAction)) throw new Error("INVALID_REVIEW_ACTION");
  if (cleanAction === "REFUND_CONFIRMED" && !cleanRefundReference) throw new Error("REFUND_REFERENCE_REQUIRED");
  return resolveServiceBookingPaymentReview({
    paymentId: cleanPaymentId,
    adminId: cleanAdminId,
    action: cleanAction,
    note: cleanNote,
    refundReference: cleanAction === "REFUND_CONFIRMED" ? cleanRefundReference : null,
  });
}
