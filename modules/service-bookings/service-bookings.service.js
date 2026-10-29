import { randomUUID } from "node:crypto";
import { isPaymentProviderEnabled } from "@/lib/paymentProviders";
import { getPayHeroTransactionStatus, initiatePayHeroPayment, validatePayHeroPayment } from "@/lib/payhero";
import { getPesapalConfig, getPesapalTransactionStatus, normalizePesapalBillingAddress, submitPesapalOrder } from "@/lib/pesapal";
import { getPesapalAmount, normalizePesapalStatus, PAYMENT_RESULT } from "@/modules/payments";
import { verifyStkPayment } from "@/lib/mpesaStkQuery";
import { failServiceBookingPayment, failServiceBookingPaymentByReference, findBookableService, findServiceBooking, findServiceBookingForPayment, findServiceBookingPaymentByReferences, listRecentServiceBookingPaymentResolutions, listServiceBookingPaymentReviews, listServiceBookings, reserveServiceBookingPayment, resolveServiceBookingPaymentReview, saveServiceBookingProviderReference, settleServiceBookingPayment, transitionServiceBooking, upsertServiceBooking } from "./service-bookings.repository.js";

const transitions = { INQUIRY: ["QUOTED", "CANCELLED"], QUOTED: ["ACCEPTED", "CANCELLED"], ACCEPTED: ["DEPOSIT_PENDING", "CANCELLED"], DEPOSIT_PENDING: ["CANCELLED"], CONFIRMED: ["IN_PROGRESS", "DISPUTED"], IN_PROGRESS: ["DELIVERED", "DISPUTED"], DELIVERED: ["BALANCE_PENDING", "DISPUTED"], BALANCE_PENDING: ["DISPUTED"], COMPLETED: [], CANCELLED: [], DISPUTED: [] };
const clean = (value, max = 2000) => typeof value === "string" ? value.trim().slice(0, max) : "";
const paymentProviderFromReference = (reference) => reference?.startsWith("SBP-PP-") ? "PESAPAL" : reference?.startsWith("SBP-MP-") ? "MPESA" : "PAYHERO";

function normalizeMpesaPhone(phone) {
  const value = String(phone || "").replace(/[\s-]/g, "");
  if (/^0[17]\d{8}$/.test(value)) return `254${value.slice(1)}`;
  if (/^\+254[17]\d{8}$/.test(value)) return value.slice(1);
  if (/^254[17]\d{8}$/.test(value)) return value;
  throw new Error("Enter a valid Kenyan M-Pesa phone number.");
}

function getMpesaConfig() {
  const shortcode = process.env.MPESA_SHORTCODE?.trim();
  const passkey = process.env.MPESA_PASSKEY?.trim();
  const consumerKey = process.env.MPESA_CONSUMER_KEY?.trim();
  const consumerSecret = process.env.MPESA_CONSUMER_SECRET?.trim();
  if (!shortcode || !passkey || !consumerKey || !consumerSecret) throw new Error("M-Pesa STK Push is not configured");
  const environment = process.env.MPESA_ENVIRONMENT?.trim().toLowerCase();
  const baseUrl = ["production", "prod", "live"].includes(environment) ? "https://api.safaricom.co.ke" : "https://sandbox.safaricom.co.ke";
  return { shortcode, passkey, consumerKey, consumerSecret, baseUrl };
}

async function initiateMpesaServiceStk({ amount, phone, reference, type, origin }) {
  const config = getMpesaConfig();
  const normalizedPhone = normalizeMpesaPhone(phone);
  const authResponse = await fetch(`${config.baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${Buffer.from(`${config.consumerKey}:${config.consumerSecret}`).toString("base64")}` },
    signal: AbortSignal.timeout(15000),
  });
  const authData = await authResponse.json().catch(() => ({}));
  if (!authResponse.ok || !authData.access_token) throw new Error("Unable to authenticate with M-Pesa");

  const now = new Date(Date.now() + 3 * 60 * 60 * 1000);
  const timestamp = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}${String(now.getUTCDate()).padStart(2, "0")}${String(now.getUTCHours()).padStart(2, "0")}${String(now.getUTCMinutes()).padStart(2, "0")}${String(now.getUTCSeconds()).padStart(2, "0")}`;
  const password = Buffer.from(`${config.shortcode}${config.passkey}${timestamp}`).toString("base64");
  const callbackUrl = process.env.MPESA_CALLBACK_URL?.trim() || `${origin}/api/mpesa-callback`;
  const response = await fetch(`${config.baseUrl}/mpesa/stkpush/v1/processrequest`, {
    method: "POST",
    headers: { Authorization: `Bearer ${authData.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      BusinessShortCode: config.shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: "CustomerPayBillOnline",
      Amount: Math.round(amount),
      PartyA: normalizedPhone,
      PartyB: config.shortcode,
      PhoneNumber: normalizedPhone,
      CallBackURL: callbackUrl,
      AccountReference: "NEXASERVICE",
      TransactionDesc: type === "DEPOSIT" ? "Svc deposit" : "Svc balance",
    }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.ResponseCode !== "0" || !data.CheckoutRequestID) {
    const error = new Error(data.ResponseDescription || "M-Pesa STK Push could not be started");
    error.paymentRejected = response.ok || [400, 401, 403, 422].includes(response.status);
    throw error;
  }
  return { checkoutRequestId: data.CheckoutRequestID, phone: normalizedPhone };
}

export async function getServiceBookings(userId, status, storeId) {
  const rows = await listServiceBookings(userId, status?.toUpperCase(), storeId);
  return rows.map((booking) => ({
    ...booking,
    viewerRole: booking.buyerId === userId ? "BUYER" : (storeId ? (booking.storeId === storeId ? "SELLER" : "BUYER") : "SELLER"),
  }));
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
export async function updateServiceBooking(userId, input, storeId) {
  const booking = await findServiceBooking(clean(input.bookingId, 100));
  if (!booking) throw new Error("BOOKING_NOT_FOUND");
  const isSeller = storeId ? booking.storeId === storeId : booking.sellerId === userId;
  if (booking.buyerId !== userId && !isSeller) throw new Error("FORBIDDEN");
  const next = clean(input.status, 40).toUpperCase();
  if (!transitions[booking.status]?.includes(next)) throw new Error("INVALID_TRANSITION");
  if (["QUOTED", "DEPOSIT_PENDING", "IN_PROGRESS", "DELIVERED"].includes(next) && !isSeller) throw new Error("SELLER_REQUIRED");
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

export async function initiateServiceBookingPayment(userId, bookingId, type, paymentPhone, origin, requestedProvider = "PAYHERO") {
  const booking = await findServiceBookingForPayment(bookingId);
  if (!booking) throw new Error("BOOKING_NOT_FOUND");
  if (booking.buyerId !== userId) throw new Error("FORBIDDEN");
  const installment = String(type || "").toUpperCase();
  if (!["DEPOSIT", "BALANCE"].includes(installment)) throw new Error("INVALID_INSTALLMENT");
  const expectedStatus = installment === "DEPOSIT" ? "DEPOSIT_PENDING" : "BALANCE_PENDING";
  if (booking.status !== expectedStatus) throw new Error("PAYMENT_NOT_DUE");
  const amount = installment === "DEPOSIT" ? Number(booking.depositAmount) : Number(booking.quotedAmount) - Number(booking.depositAmount);
  if (!Number.isInteger(amount) || amount < 10) throw new Error("INVALID_PAYMENT_AMOUNT");
  const provider = String(requestedProvider || "PAYHERO").trim().toUpperCase();
  if (!isPaymentProviderEnabled(provider)) throw new Error("INVALID_PAYMENT_PROVIDER");
  let normalizedPhone = "";
  let pesapalBillingAddress;
  if (provider === "PAYHERO") {
    ({ normalizedPhone } = validatePayHeroPayment({ amount, phone: paymentPhone }));
  } else if (provider === "MPESA") {
    getMpesaConfig();
    normalizedPhone = normalizeMpesaPhone(paymentPhone);
  } else {
    getPesapalConfig();
    pesapalBillingAddress = normalizePesapalBillingAddress({ email: booking.buyer?.email, phone: paymentPhone });
  }
  const providerCode = provider === "PESAPAL" ? "PP" : provider === "MPESA" ? "MP" : "PH";
  const reference = `SBP-${providerCode}-${randomUUID()}`;
  const now = new Date();
  const { payment } = await reserveServiceBookingPayment({ bookingId, buyerId: userId, type: installment, reference, now });
  try {
    if (provider === "PAYHERO") {
      const callbackUrl = process.env.PAYHERO_CALLBACK_URL?.trim() || `${origin}/api/payhero/callback`;
      const result = await initiatePayHeroPayment({ amount, phone: normalizedPhone, reference, callbackUrl, customerName: booking.buyer?.email });
      await saveServiceBookingProviderReference(payment.id, result.reference);
      return { reference: result.reference || reference, amount, type: installment, provider };
    }
    if (provider === "PESAPAL") {
      const { ipnId } = getPesapalConfig();
      const result = await submitPesapalOrder({
        id: reference,
        currency: process.env.PESAPAL_CURRENCY?.trim() || "KES",
        amount: Number(amount.toFixed(2)),
        description: `Service booking ${installment.toLowerCase()}`,
        callback_url: `${origin}/api/pesapal/callback`,
        cancellation_url: `${origin}/services/bookings?payment=cancelled`,
        notification_id: ipnId,
        billing_address: pesapalBillingAddress,
      });
      if (!result.order_tracking_id || !result.redirect_url) throw new Error("Pesapal did not return a payment redirect URL");
      await saveServiceBookingProviderReference(payment.id, String(result.order_tracking_id));
      return { reference, redirectUrl: result.redirect_url, amount, type: installment, provider };
    }
    const result = await initiateMpesaServiceStk({ amount, phone: normalizedPhone, reference, type: installment, origin });
    await saveServiceBookingProviderReference(payment.id, result.checkoutRequestId);
    return { reference, amount, type: installment, provider, checkoutRequestId: result.checkoutRequestId };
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
  const provider = paymentProviderFromReference(payment.payheroReference);
  if (provider === "MPESA") return { settled: false, status: "PENDING" };
  if (provider === "PESAPAL") {
    const incomingTrackingId = references.find((reference) => typeof reference === "string" && !reference.startsWith("SBP-"));
    if (incomingTrackingId && payment.providerReference && incomingTrackingId !== payment.providerReference) throw new Error("PAYMENT_REFERENCE_MISMATCH");
    const trackingId = payment.providerReference || incomingTrackingId;
    if (!trackingId) return { settled: false, status: "PENDING", needsSupport: true };
    const providerResult = await getPesapalTransactionStatus(trackingId);
    const merchantReference = providerResult.merchant_reference || providerResult.merchantReference;
    if (merchantReference && merchantReference !== payment.payheroReference) throw new Error("PAYMENT_REFERENCE_MISMATCH");
    if (!payment.providerReference) {
      if (merchantReference !== payment.payheroReference) throw new Error("PAYMENT_REFERENCE_MISMATCH");
      await saveServiceBookingProviderReference(payment.id, trackingId);
    }
    const status = normalizePesapalStatus(providerResult);
    if (status === PAYMENT_RESULT.FAILED || status === PAYMENT_RESULT.INVALID) {
      await failServiceBookingPayment(payment.id, payment.payheroReference);
      return { settled: false, status: "FAILED" };
    }
    if (status !== PAYMENT_RESULT.COMPLETED) return { settled: false, status: "PENDING" };
    const receipt = providerResult.confirmation_code || providerResult.confirmationCode || providerResult.order_tracking_id || trackingId;
    return settleServiceBookingPayment([payment.payheroReference], getPesapalAmount(providerResult), String(receipt), providerResult.payment_phone || providerResult.phone_number);
  }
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

export async function reconcileMpesaServiceBookingCallback(checkoutRequestId, resultCode, details = {}) {
  const payment = await findServiceBookingPaymentByReferences([checkoutRequestId]);
  if (!payment || paymentProviderFromReference(payment.payheroReference) !== "MPESA") return null;
  if (payment.status === "COMPLETED") return { handled: "service-booking", settled: false, alreadyPaid: true };
  if (payment.providerReference !== checkoutRequestId) throw new Error("PAYMENT_REFERENCE_MISMATCH");

  const verification = await verifyStkPayment(checkoutRequestId);
  if (String(resultCode) === "0") {
    if (!verification.verified) throw new Error("M-Pesa STK query did not confirm service booking payment");
    const result = await settleServiceBookingPayment(
      [payment.payheroReference],
      details.amount,
      details.receipt,
      details.phone,
    );
    return { handled: "service-booking", ...result };
  }

  const queryResult = verification.result || {};
  if (String(queryResult.CheckoutRequestID || "") !== checkoutRequestId || String(queryResult.ResultCode || "0") === "0") {
    return { handled: "service-booking", settled: false, status: "PENDING" };
  }
  await failServiceBookingPayment(payment.id, payment.payheroReference);
  return { handled: "service-booking", settled: false, status: "FAILED" };
}

export async function refreshServiceBookingPayment(userId, bookingId) {
  const booking = await findServiceBookingForPayment(bookingId);
  if (!booking) throw new Error("BOOKING_NOT_FOUND");
  if (booking.buyerId !== userId) throw new Error("FORBIDDEN");
  const pending = booking.payments.filter((payment) => payment.status === "PROCESSING");
  return Promise.all(pending.map(async (payment) => {
    const provider = paymentProviderFromReference(payment.payheroReference);
    if (provider === "MPESA") {
      const verification = await verifyStkPayment(payment.providerReference);
      if (!verification.verified) return { settled: false, status: "PENDING" };
      const items = verification.result?.CallbackMetadata?.Item || [];
      const receipt = items.find((item) => item.Name === "MpesaReceiptNumber")?.Value;
      const amount = items.find((item) => item.Name === "Amount")?.Value;
      const phone = items.find((item) => item.Name === "PhoneNumber")?.Value;
      if (!receipt || amount == null) return { settled: false, status: "PENDING", providerVerified: true };
      return settleServiceBookingPayment([payment.payheroReference], amount, receipt, phone);
    }
    return reconcileServiceBookingPaymentCallback([payment.payheroReference]);
  }));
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
