import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma.js";
import { getPesapalConfig, normalizePesapalBillingAddress, submitPesapalOrder } from "@/lib/pesapal";
import { getPayHeroTransactionStatus, initiatePayHeroPayment } from "@/lib/payhero";
import { initiateMpesaStkPush } from "@/lib/mpesaStkPush";
import { attachStayPaymentReference, createStayHold, createStayPaymentAttempt, expireStayBooking, expireUnstartedStayPaymentAttempt, markStayPaymentAttemptForReview, reconcilePayHeroStayPayment, reconcileUnmatchedMpesaPayment, reconcileUnmatchedPesapalPayment, settleMpesaStayPayment, settlePesapalStayPayment } from "@/modules/stays/index.js";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { verifyStkPayment } from "@/lib/mpesaStkQuery";
import { normalizeKenyanMpesaPhone } from "@/lib/mpesaStkPush";
import { getPesapalTransactionStatus } from "@/lib/pesapal";
import { isStayMockPaymentEnabled } from "@/modules/stays/stay-payment-mode.js";
import logger from "@/lib/logger";

export const dynamic = "force-dynamic";
const log = logger.child({ module: "stay-bookings-route" });

export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const bookings = await prisma.stayBooking.findMany({
    where: { OR: [{ guestId: userId }, { unit: { accommodation: { product: { store: { userId } } } } }] },
    include: {
      refundRecord: true,
      paymentAttempts: {
        where: { status: "SUCCEEDED" },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { paymentDestination: true },
      },
      guest: { select: { id: true, name: true, email: true, phoneNumber: true } },
      unit: {
        include: {
          accommodation: {
            include: {
              product: {
                select: {
                  id: true,
                  name: true,
                  location: true,
                  images: true,
                  store: { select: { userId: true, contact: true, user: { select: { phoneNumber: true } } } },
                },
              },
            },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" }, take: 100,
  });
  return NextResponse.json({
    bookings: bookings.map((booking) => {
      const { paymentAttempts, ...bookingDetails } = booking;
      const store = booking.unit.accommodation.product.store;
      const isHost = store?.userId === userId;
      const { phoneNumber: guestPhoneNumber, ...guest } = booking.guest;
      const { contact: hostContact, user: storeUser, ...publicStore } = store || {};
      return {
        ...bookingDetails,
        guest,
        unit: {
          ...booking.unit,
          accommodation: {
            ...booking.unit.accommodation,
            product: {
              ...booking.unit.accommodation.product,
              store: store ? publicStore : null,
            },
          },
        },
        isHost,
        whatsappContact: booking.status === "CONFIRMED"
          ? isHost
            ? paymentAttempts?.[0]?.paymentDestination || guestPhoneNumber
            : storeUser?.phoneNumber || hostContact
          : null,
      };
    }),
  });
}

export async function POST(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Sign in to book a stay" }, { status: 401 });
  let mockPaymentMode;
  try {
    mockPaymentMode = isStayMockPaymentEnabled();
  } catch {
    return NextResponse.json({ error: "Test payment mode is not allowed in this environment" }, { status: 503 });
  }
  const limit = await checkRateLimit(`stay-booking:${userId}`, 5, 60_000);
  if (!limit.allowed) return NextResponse.json({ error: "Too many booking attempts. Try again shortly." }, { status: 429 });
  let body;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request" }, { status: 400 }); }
  const { unitId, checkIn, checkOut, guests, paymentMethod, phone } = body || {};
  const rooms = Number(body?.rooms ?? 1);
  if (!unitId || !["MPESA", "PESAPAL", "PAYHERO", ...(mockPaymentMode ? ["MOCK"] : [])].includes(paymentMethod)) return NextResponse.json({ error: "Select a stay and payment method" }, { status: 400 });
  if (mockPaymentMode && paymentMethod !== "MOCK") return NextResponse.json({ error: "Only mocked payments are enabled in this test server" }, { status: 400 });
  let booking;
  let attempt;
  let providerRequestStarted = false;
  let providerReference;
  let provider = paymentMethod;
  try {
    booking = await createStayHold({ guestId: userId, unitId, checkIn, checkOut, guests, rooms });
    const amount = Number(booking.totalPriceSnapshot);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error("Stay total must be greater than zero");
    if (paymentMethod === "MOCK") {
      provider = "MOCK";
      attempt = await createStayPaymentAttempt(booking.id, "MPESA");
      providerRequestStarted = true;
      providerReference = `STAY-MOCK-${attempt.reference}`;
      await attachStayPaymentReference({ bookingId: booking.id, attemptId: attempt.id, provider: "MPESA", providerReference });
      const settled = await settleMpesaStayPayment(providerReference, null, {
        verifyPayment: async (reference) => ({
          verified: reference === providerReference,
          status: reference === providerReference ? "SUCCEEDED" : "FAILED",
          amount,
        }),
      });
      if (!settled?.settled) throw new Error("Mock payment could not be verified");
      return NextResponse.json({ bookingId: booking.id, status: "CONFIRMED", payment: "MOCK_VERIFIED" });
    }
    if (paymentMethod === "MPESA") {
      if (!Number.isInteger(amount)) throw new Error("M-Pesa supports whole KES amounts; choose Pesapal for this total");
      const normalizedPhone = normalizeKenyanMpesaPhone(phone);
      attempt = await createStayPaymentAttempt(booking.id, "MPESA", { paymentDestination: normalizedPhone });
      providerRequestStarted = true;
      const result = await initiateMpesaStkPush({ amountKes: amount, phone: normalizedPhone, accountReference: attempt.reference.slice(0, 12), transactionDesc: "NexaAfriqa stay booking", callbackUrl: `${new URL(request.url).origin}/api/mpesa-callback` });
      providerReference = result.checkoutRequestId;
      await attachStayPaymentReference({ bookingId: booking.id, attemptId: attempt.id, provider: "MPESA", providerReference });
      const recovered = await reconcileUnmatchedMpesaPayment(providerReference, { verifyPayment: verifyStkPayment });
      return NextResponse.json({ bookingId: booking.id, status: recovered?.result?.settled ? "CONFIRMED" : "PENDING", holdExpiresAt: booking.holdExpiresAt, payment: "STK_PUSH_SENT" });
    }
    if (paymentMethod === "PAYHERO") {
      if (!Number.isInteger(amount)) throw new Error("PayHero supports whole KES amounts; adjust the stay dates or choose another payment method");
      attempt = await createStayPaymentAttempt(booking.id, "PAYHERO", { paymentDestination: phone || null });
      const merchantReference = `STAY-${attempt.reference}`;
      providerRequestStarted = true;
      const result = await initiatePayHeroPayment({
        amount, phone, reference: merchantReference,
        callbackUrl: process.env.PAYHERO_CALLBACK_URL?.trim() || `${new URL(request.url).origin}/api/payhero/callback`,
      });
      providerReference = result.reference;
      await attachStayPaymentReference({ bookingId: booking.id, attemptId: attempt.id, provider: "PAYHERO", providerReference });
      const recovered = await reconcilePayHeroStayPayment([merchantReference, providerReference], { getStatus: getPayHeroTransactionStatus });
      if (recovered?.settled) {
        return NextResponse.json({ bookingId: booking.id, status: "CONFIRMED", payment: "VERIFIED" });
      }
      return NextResponse.json({ bookingId: booking.id, status: "PENDING", holdExpiresAt: booking.holdExpiresAt, payment: "STK_PUSH_SENT" });
    }
    attempt = await createStayPaymentAttempt(booking.id, "PESAPAL", { paymentDestination: phone || null });
    const { ipnId } = getPesapalConfig();
    const guest = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    const merchantReference = `STAY-${attempt.reference}`;
    providerRequestStarted = true;
    const response = await submitPesapalOrder({ id: merchantReference, currency: "KES", amount: Number(amount.toFixed(2)), description: "NexaAfriqa stay booking", callback_url: `${new URL(request.url).origin}/api/pesapal/callback`, cancellation_url: `${new URL(request.url).origin}/rentals?payment=cancelled`, notification_id: ipnId, billing_address: normalizePesapalBillingAddress({ email: guest?.email, phone }) });
    if (!response.order_tracking_id || !response.redirect_url) throw new Error("Pesapal did not return a checkout URL");
    providerReference = response.order_tracking_id;
    await attachStayPaymentReference({ bookingId: booking.id, attemptId: attempt.id, provider: "PESAPAL", providerReference });
    const recovered = await reconcileUnmatchedPesapalPayment(providerReference, { getStatus: getPesapalTransactionStatus });
    if (recovered?.result?.reviewRequired) return NextResponse.json({ bookingId: booking.id, status: "PENDING", payment: "MANUAL_REVIEW" });
    return NextResponse.json({ bookingId: booking.id, status: "PENDING", holdExpiresAt: booking.holdExpiresAt, redirectUrl: response.redirect_url });
  } catch (error) {
    let recoveredPayment = null;
    let paymentNeedsReview = false;
    if (booking && attempt && providerRequestStarted && providerReference) {
      try {
        recoveredPayment = provider === "MPESA"
          ? await settleMpesaStayPayment(providerReference, null, { verifyPayment: verifyStkPayment })
          : null;
        if (provider === "PESAPAL") recoveredPayment = await settlePesapalStayPayment(providerReference, { getStatus: getPesapalTransactionStatus });
        if (provider === "PAYHERO") recoveredPayment = await reconcilePayHeroStayPayment([`STAY-${attempt.reference}`, providerReference], { getStatus: getPayHeroTransactionStatus });
      } catch { /* The reconciliation job will query this attempt later. */ }
    } else if (booking && attempt && !providerRequestStarted) {
      await expireUnstartedStayPaymentAttempt(booking.id, attempt.id).catch(() => {});
    } else if (booking && !attempt) {
      await expireStayBooking(booking.id).catch((expirationError) => {
        log.error({ bookingId: booking.id, err: expirationError }, "Could not expire stay hold after checkout setup failed");
      });
    } else if (booking && attempt && error?.paymentRejected) {
      await expireUnstartedStayPaymentAttempt(booking.id, attempt.id).catch(() => {});
    } else if (booking && attempt && providerRequestStarted && !providerReference) {
      await markStayPaymentAttemptForReview(booking.id, attempt.id, "PROVIDER_INITIATION_RESULT_UNKNOWN").catch(() => {});
      paymentNeedsReview = true;
    }
    if (recoveredPayment?.settled) return NextResponse.json({ bookingId: booking.id, status: "CONFIRMED", payment: "VERIFIED" });
    if (recoveredPayment?.reviewRequired || paymentNeedsReview) return NextResponse.json({ bookingId: booking.id, status: "PENDING", payment: "MANUAL_REVIEW" }, { status: 202 });
    const conflict = error.message === "DATES_UNAVAILABLE";
    const forbidden = error.message === "CANNOT_BOOK_OWN_STAY";
    const missing = error.message === "STAY_NOT_FOUND";
    return NextResponse.json({ error: conflict ? "Those dates are no longer available" : forbidden ? "You cannot book your own stay" : missing ? "Stay not found" : error.message || "Could not start payment" }, { status: conflict ? 409 : missing ? 404 : forbidden ? 403 : 400 });
  }
}
