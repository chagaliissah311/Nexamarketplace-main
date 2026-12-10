import prisma from "@/lib/prisma.js";
import { getAvailableUnits, getAvailableUnitsForRange, quoteStay } from "./stay-inventory.service.js";
import { inngest } from "@/inngest/client";
import { sendBookingNotifications } from "@/modules/notifications";
import { randomUUID } from "node:crypto";
import logger from "@/lib/logger";
import { isDateWithinStay, isStayCancellationWithinPolicy, stayRefundAmountFromSnapshot } from "./stay-refund-policy.js";
import { invalidateStaySearchCache } from "./stay-search-cache.service.js";
import { validateStayDateRange } from "./stay-limits.js";

const HOLD_MS = 30 * 60 * 1000;
const ACTIVE = ["PENDING", "CONFIRMED"];
const log = logger.child({ module: "stay-booking" });
const stayBookingOwnerInclude = {
  unit: {
    include: {
      accommodation: {
        include: {
          product: { select: { store: { select: { userId: true } } } },
        },
      },
    },
  },
};

async function recordStayBookingEarnings(tx, booking, paymentMethod) {
  const userId = booking.unit?.accommodation?.product?.store?.userId;
  if (!userId) return;
  const earning = await tx.sellerLedgerEntry.createMany({
    data: [{
      userId,
      entryType: "EARNING",
      amount: booking.totalPriceSnapshot,
      referenceType: "STAY_BOOKING",
      referenceId: booking.id,
      metadata: { paymentMethod },
    }],
    skipDuplicates: true,
  });
  if (earning.count) {
    await tx.vendorBalance.upsert({
      where: { userId },
      create: { userId, balance: booking.totalPriceSnapshot, heldAmount: 0 },
      update: { balance: { increment: booking.totalPriceSnapshot } },
    });
  }
}

export async function createStayHold({ guestId, unitId, checkIn, checkOut, guests, rooms = 1, db = prisma, now = new Date() }) {
  if (!guestId) throw new Error("AUTH_REQUIRED");
  const dates = validateStayDateRange(checkIn, checkOut);
  try {
    const booking = await db.$transaction(async (tx) => {
      const locked = await tx.$queryRaw`SELECT "id" FROM "AccommodationUnit" WHERE "id" = ${unitId} FOR UPDATE`;
      if (!locked.length) throw new Error("STAY_NOT_FOUND");
      const quote = await quoteStay(unitId, dates.checkIn, dates.checkOut, guests, tx, rooms, { includeHostOwner: true });
      if (quote.hostUserId === guestId) throw new Error("CANNOT_BOOK_OWN_STAY");
      if (await getAvailableUnits(unitId, quote.checkIn, quote.checkOut, tx) < rooms) throw new Error("DATES_UNAVAILABLE");
      return tx.stayBooking.create({
        data: {
          guestId, unitId, checkIn: quote.checkIn, checkOut: quote.checkOut, guests, rooms,
          nights: quote.nights, nightlyPriceSnapshot: quote.nightlyPriceSnapshot,
          cleaningFeeSnapshot: quote.cleaningFeeSnapshot, totalPriceSnapshot: quote.totalPriceSnapshot,
          cancellationPolicySnapshot: quote.cancellationPolicySnapshot,
          currency: quote.currency, holdExpiresAt: new Date(now.getTime() + HOLD_MS),
        },
      });
    }, { maxWait: 5_000, timeout: 15_000 });
    await invalidateStaySearchCache();
    return booking;
  } catch (error) {
    if (["STAY_NOT_FOUND", "CANNOT_BOOK_OWN_STAY", "DATES_UNAVAILABLE"].includes(error?.message)) throw error;
    if (error?.code === "P2002" || error?.code === "P2004" || error?.code === "P2010" || error?.code === "23P01") throw new Error("DATES_UNAVAILABLE");
    throw error;
  }
}

export async function createStayPaymentAttempt(bookingId, provider, { paymentDestination = null, db = prisma } = {}) {
  const reference = randomUUID();
  return db.$transaction(async (tx) => {
    const attempt = await tx.stayPaymentAttempt.create({ data: { bookingId, provider, reference, paymentDestination } });
    const booking = await tx.stayBooking.updateMany({
      where: { id: bookingId, status: "PENDING", paymentReviewRequired: false, holdExpiresAt: { gt: new Date() } },
      data: { paymentReference: `ATTEMPT:${reference}` },
    });
    if (!booking.count) throw new Error("HOLD_EXPIRED");
    return attempt;
  });
}

export async function attachStayPaymentReference({ bookingId, attemptId, provider, providerReference, db = prisma }) {
  await db.$transaction(async (tx) => {
    const attempt = await tx.stayPaymentAttempt.updateMany({
      where: { id: attemptId, bookingId, provider, status: "INITIATED" },
      data: { providerReference, status: "PENDING" },
    });
    if (!attempt.count) {
      const settledAttempt = await tx.stayPaymentAttempt.updateMany({
        where: { id: attemptId, bookingId, provider, status: { in: ["SUCCEEDED", "FAILED", "REVIEW"] } },
        data: { providerReference },
      });
      if (!settledAttempt.count) throw new Error("PAYMENT_ATTEMPT_NOT_FOUND");
    }
    await tx.stayBooking.updateMany({ where: { id: bookingId, status: "PENDING" }, data: { paymentReference: `${provider}:${providerReference}` } });
  });
}

async function setPaymentReview(booking, attemptId, reason, db, now) {
  await db.$transaction(async (tx) => {
    await tx.stayBooking.updateMany({ where: { id: booking.id, status: { in: ["PENDING", "EXPIRED", "CANCELLED"] } }, data: { paymentReviewRequired: true } });
    if (attemptId) await tx.stayPaymentAttempt.updateMany({ where: { id: attemptId }, data: { status: "REVIEW", lastCheckedAt: now } });
  });
  log.error({ bookingId: booking.id, paymentAttemptId: attemptId, reason }, "Stay payment requires manual review");
  return { handled: true, settled: false, reviewRequired: true };
}

export async function recordUnmatchedMpesaPayment({ checkoutId, merchantRequestId, resultCode, callbackAmount, db = prisma }) {
  if (!checkoutId) return null;
  return db.unmatchedPayment.upsert({
    where: { provider_providerReference: { provider: "MPESA", providerReference: String(checkoutId) } },
    create: {
      provider: "MPESA", providerReference: String(checkoutId),
      merchantRequestId: merchantRequestId ? String(merchantRequestId) : null,
      resultCode: resultCode == null ? null : String(resultCode),
      callbackAmount: callbackAmount != null && Number.isFinite(Number(callbackAmount)) ? Number(callbackAmount) : null,
    },
    update: {},
  });
}

export async function reconcileUnmatchedMpesaPayment(checkoutId, { verifyPayment, db = prisma, now = new Date() }) {
  const attempt = await db.stayPaymentAttempt.findUnique({ where: { providerReference: String(checkoutId) } });
  if (!attempt) return { matched: false };
  const result = await settleMpesaStayPayment(String(checkoutId), null, { verifyPayment, db, now });
  await db.unmatchedPayment.updateMany({
    where: { provider: "MPESA", providerReference: String(checkoutId), matchedAt: null },
    data: { attemptId: attempt.id, matchedAt: now },
  });
  return { matched: true, result };
}

export async function expireUnstartedStayPaymentAttempt(bookingId, attemptId, db = prisma) {
  const result = await db.$transaction(async (tx) => {
    await tx.stayPaymentAttempt.updateMany({ where: { id: attemptId, status: "INITIATED" }, data: { status: "FAILED" } });
    return tx.stayBooking.updateMany({ where: { id: bookingId, status: "PENDING", paymentReviewRequired: false }, data: { status: "EXPIRED", holdExpiresAt: null } });
  });
  if (result.count) await invalidateStaySearchCache();
  return result;
}

export async function markStayPaymentAttemptForReview(bookingId, attemptId, reason, db = prisma, now = new Date()) {
  await db.$transaction(async (tx) => {
    await tx.stayBooking.updateMany({ where: { id: bookingId, status: "PENDING" }, data: { paymentReviewRequired: true } });
    await tx.stayPaymentAttempt.updateMany({ where: { id: attemptId }, data: { status: "REVIEW", lastCheckedAt: now } });
  });
  log.error({ bookingId, paymentAttemptId: attemptId, reason }, "Stay payment initiation outcome requires manual review");
}

export async function settleMpesaStayPayment(checkoutId, _callbackResultCode, { verifyPayment, db = prisma, now = new Date() }) {
  const attempt = await db.stayPaymentAttempt.findUnique({
    where: { providerReference: String(checkoutId) }, include: { booking: { include: stayBookingOwnerInclude } },
  });
  if (!attempt) return null;
  const booking = attempt.booking;
  if (["CONFIRMED", "COMPLETED"].includes(booking.status) || booking.paymentReviewRequired) return { handled: true, alreadyProcessed: true };
  const verification = await verifyPayment(String(checkoutId));
  const verifiedAmount = verification?.amount != null && Number.isFinite(Number(verification.amount)) ? Number(verification.amount) : null;
  await db.stayPaymentAttempt.updateMany({ where: { id: attempt.id }, data: { lastCheckedAt: now, verifiedAmount } });
  if (verification?.status === "FAILED") {
    const failed = await db.$transaction(async (tx) => {
      const expired = await tx.stayBooking.updateMany({ where: { id: booking.id, status: "PENDING", paymentReviewRequired: false }, data: { status: "EXPIRED", holdExpiresAt: null } });
      await tx.stayPaymentAttempt.updateMany({ where: { id: attempt.id }, data: { status: "FAILED", lastCheckedAt: now } });
      return expired;
    });
    if (failed.count) await invalidateStaySearchCache();
    return { handled: true, settled: false, failed: true };
  }
  if (!verification?.verified) return { handled: true, settled: false, pending: true };
  const providerAmount = Number(verifiedAmount);
  if (!Number.isFinite(providerAmount) || Math.abs(providerAmount - Number(booking.totalPriceSnapshot)) > 0.01) {
    return setPaymentReview(booking, attempt.id, "PROVIDER_AMOUNT_MISMATCH", db, now);
  }
  if (booking.status !== "PENDING" || !booking.holdExpiresAt || booking.holdExpiresAt <= now) {
    return setPaymentReview(booking, attempt.id, "PAYMENT_ARRIVED_AFTER_HOLD_EXPIRY", db, now);
  }
  const result = await db.$transaction(async (tx) => {
    const settled = await tx.stayBooking.updateMany({
      where: { id: booking.id, status: "PENDING", paymentReviewRequired: false, holdExpiresAt: { gt: now } },
      data: { status: "CONFIRMED", holdExpiresAt: null },
    });
    if (settled.count) {
      await tx.stayPaymentAttempt.updateMany({ where: { id: attempt.id }, data: { status: "SUCCEEDED", lastCheckedAt: now } });
      await recordStayBookingEarnings(tx, booking, attempt.provider);
    }
    return settled;
  });
  if (result.count) await invalidateStaySearchCache();
  if (!result.count) {
    const current = await db.stayBooking.findUnique({ where: { id: booking.id } });
    if (current?.status === "PENDING" && !current.paymentReviewRequired) return setPaymentReview(booking, attempt.id, "PAYMENT_SETTLEMENT_RACE", db, now);
  }
  if (result.count) {
    try { await inngest.send({ name: "stay/booking.confirmed", data: { bookingId: booking.id } }); } catch {}
  }
  return { handled: true, settled: Boolean(result.count), alreadyProcessed: result.count === 0 };
}

export async function settlePesapalStayPayment(trackingId, { getStatus, db = prisma, now = new Date() }) {
  const attempt = await db.stayPaymentAttempt.findUnique({ where: { providerReference: String(trackingId) }, include: { booking: { include: stayBookingOwnerInclude } } });
  const booking = attempt?.booking || await db.stayBooking.findFirst({ where: { paymentReference: `PESAPAL:${trackingId}` }, include: stayBookingOwnerInclude });
  if (!booking) return null;
  if (["CONFIRMED", "COMPLETED"].includes(booking.status) || booking.paymentReviewRequired) return { handled: true, alreadyProcessed: true, settled: booking.status === "CONFIRMED" };
  const providerResult = await getStatus(trackingId);
  const status = String(providerResult?.status_code ?? providerResult?.statusCode ?? "");
  const description = String(providerResult?.payment_status_description ?? providerResult?.paymentStatusDescription ?? "").toUpperCase();
  const paid = status === "1" || ["COMPLETED", "COMPLETE", "PAID", "SUCCESS", "SUCCESSFUL"].includes(description);
  const failed = status === "2" || ["FAILED", "FAILURE", "CANCELLED", "CANCELED"].includes(description);
  if (paid) {
    const receivedAmount = Number(providerResult?.amount ?? providerResult?.Amount);
    if (!Number.isFinite(receivedAmount) || Math.abs(receivedAmount - Number(booking.totalPriceSnapshot)) > 0.01) {
      throw new Error("PESAPAL_STAY_AMOUNT_MISMATCH");
    }
  }
  if (paid && (booking.status !== "PENDING" || !booking.holdExpiresAt || booking.holdExpiresAt <= now)) {
    return setPaymentReview(booking, attempt?.id, "PESAPAL_PAYMENT_AFTER_HOLD_EXPIRY", db, now);
  }
  if (!paid && !failed) return { handled: true, settled: false, pending: true };
  const result = await db.$transaction(async (tx) => {
    const updated = await tx.stayBooking.updateMany({
      where: { id: booking.id, status: "PENDING", paymentReviewRequired: false, ...(paid ? { holdExpiresAt: { gt: now } } : {}) },
      data: { status: paid ? "CONFIRMED" : "EXPIRED", holdExpiresAt: null },
    });
    if (attempt && updated.count) await tx.stayPaymentAttempt.updateMany({ where: { id: attempt.id }, data: { status: paid ? "SUCCEEDED" : "FAILED", lastCheckedAt: now } });
    if (paid && updated.count) await recordStayBookingEarnings(tx, booking, "PESAPAL");
    return updated;
  });
  if (result.count) await invalidateStaySearchCache();
  if (paid && result.count) {
    try { await inngest.send({ name: "stay/booking.confirmed", data: { bookingId: booking.id } }); } catch {}
  }
  return { handled: true, settled: Boolean(paid && result.count), alreadyProcessed: result.count === 0 };
}

export async function reconcilePayHeroStayPayment(references, { getStatus, db = prisma, now = new Date() }) {
  const values = [...new Set((Array.isArray(references) ? references : [references]).filter((value) => typeof value === "string" && value))];
  if (!values.length) return null;
  const attemptReferences = values.map((value) => value.startsWith("STAY-") ? value.slice(5) : value);
  const attempt = await db.stayPaymentAttempt.findFirst({
    where: {
      provider: "PAYHERO",
      OR: [{ reference: { in: attemptReferences } }, { providerReference: { in: values } }],
    },
    include: { booking: { include: stayBookingOwnerInclude } },
  });
  if (!attempt) return null;
  const booking = attempt.booking;
  if (["CONFIRMED", "COMPLETED"].includes(booking.status)) return { handled: true, alreadyProcessed: true, settled: true };
  if (booking.paymentReviewRequired) return { handled: true, alreadyProcessed: true, settled: false, reviewRequired: true };

  const providerReference = attempt.providerReference || values.find((value) => value !== `STAY-${attempt.reference}`);
  if (!providerReference) return { handled: true, pending: true };
  const payload = await getStatus(providerReference);
  const result = payload?.response || payload?.data || payload || {};
  const externalReference = result.ExternalReference || result.external_reference;
  const returnedReference = result.reference || result.Reference;
  if (externalReference !== `STAY-${attempt.reference}`) {
    throw new Error("PAYHERO_STAY_REFERENCE_MISMATCH");
  }
  if (returnedReference && returnedReference !== providerReference) {
    throw new Error("PAYHERO_STAY_REFERENCE_MISMATCH");
  }
  await db.stayPaymentAttempt.updateMany({
    where: { id: attempt.id, status: { in: ["INITIATED", "PENDING"] } },
    data: { providerReference, lastCheckedAt: now },
  });
  await db.stayBooking.updateMany({
    where: { id: booking.id, status: "PENDING" },
    data: { paymentReference: `PAYHERO:${providerReference}` },
  });

  const status = String(result.Status || result.status || "").toUpperCase();
  if (["FAILED", "CANCELLED"].includes(status)) {
    const failed = await db.$transaction(async (tx) => {
      const expired = await tx.stayBooking.updateMany({
        where: { id: booking.id, status: "PENDING", paymentReviewRequired: false },
        data: { status: "EXPIRED", holdExpiresAt: null },
      });
      if (expired.count) await tx.stayPaymentAttempt.updateMany({ where: { id: attempt.id }, data: { status: "FAILED", lastCheckedAt: now } });
      return expired;
    });
    if (failed.count) await invalidateStaySearchCache();
    return { handled: true, settled: false, failed: Boolean(failed.count) };
  }
  if (!["SUCCESS", "SUCCESSFUL", "COMPLETED"].includes(status)) {
    await db.stayPaymentAttempt.updateMany({ where: { id: attempt.id }, data: { lastCheckedAt: now } });
    return { handled: true, settled: false, pending: true };
  }

  const amount = Number(result.Amount ?? result.amount);
  if (!Number.isFinite(amount) || Math.abs(amount - Number(booking.totalPriceSnapshot)) > 0.01) {
    await db.stayPaymentAttempt.updateMany({
      where: { id: attempt.id },
      data: { providerReference, verifiedAmount: Number.isFinite(amount) ? amount : null, lastCheckedAt: now },
    });
    return setPaymentReview(booking, attempt.id, "PAYHERO_PAYMENT_AMOUNT_MISMATCH", db, now);
  }
  if (booking.status !== "PENDING" || !booking.holdExpiresAt || booking.holdExpiresAt <= now) {
    await db.stayPaymentAttempt.updateMany({
      where: { id: attempt.id },
      data: { providerReference, verifiedAmount: amount, lastCheckedAt: now },
    });
    return setPaymentReview(booking, attempt.id, "PAYHERO_PAYMENT_AFTER_HOLD_EXPIRY", db, now);
  }

  const settled = await db.$transaction(async (tx) => {
    const confirmed = await tx.stayBooking.updateMany({
      where: { id: booking.id, status: "PENDING", paymentReviewRequired: false, holdExpiresAt: { gt: now } },
      data: { status: "CONFIRMED", holdExpiresAt: null },
    });
    if (confirmed.count) {
      await tx.stayPaymentAttempt.updateMany({
        where: { id: attempt.id },
        data: { providerReference, status: "SUCCEEDED", verifiedAmount: amount, lastCheckedAt: now },
      });
      await tx.stayBooking.updateMany({
        where: { id: booking.id, status: "CONFIRMED" },
        data: { paymentReference: `PAYHERO:${providerReference}` },
      });
      await recordStayBookingEarnings(tx, booking, "PAYHERO");
    }
    return confirmed;
  });
  if (settled.count) {
    await invalidateStaySearchCache();
    try { await inngest.send({ name: "stay/booking.confirmed", data: { bookingId: booking.id } }); } catch {}
  }
  return { handled: true, settled: Boolean(settled.count), alreadyProcessed: settled.count === 0 };
}

export async function reconcileUnmatchedPesapalPayment(trackingId, { getStatus, db = prisma, now = new Date() }) {
  let attempt = await db.stayPaymentAttempt.findUnique({ where: { providerReference: String(trackingId) } });
  if (!attempt) {
    const unmatched = await db.unmatchedPayment.findUnique({
      where: { provider_providerReference: { provider: "PESAPAL", providerReference: String(trackingId) } },
    });
    const reference = unmatched?.merchantRequestId?.startsWith("STAY-") ? unmatched.merchantRequestId.slice(5) : null;
    if (reference) {
      attempt = await db.stayPaymentAttempt.findUnique({ where: { reference } });
      if (attempt) {
        await db.$transaction(async (tx) => {
          await tx.stayPaymentAttempt.updateMany({ where: { id: attempt.id }, data: { providerReference: String(trackingId), status: "PENDING" } });
          await tx.stayBooking.updateMany({ where: { id: attempt.bookingId, status: "PENDING" }, data: { paymentReference: `PESAPAL:${trackingId}` } });
        });
      }
    }
  }
  if (!attempt) return { matched: false };
  const result = await settlePesapalStayPayment(String(trackingId), { getStatus, db, now });
  await db.unmatchedPayment.updateMany({
    where: { provider: "PESAPAL", providerReference: String(trackingId), matchedAt: null },
    data: { attemptId: attempt.id, matchedAt: now },
  });
  return { matched: true, result };
}

export async function recordUnmatchedPesapalPayment({ trackingId, merchantReference, db = prisma }) {
  if (!trackingId) return null;
  return db.unmatchedPayment.upsert({
    where: { provider_providerReference: { provider: "PESAPAL", providerReference: String(trackingId) } },
    create: { provider: "PESAPAL", providerReference: String(trackingId), merchantRequestId: merchantReference ? String(merchantReference) : null },
    update: {},
  });
}

export async function listStayProducts({ productId, location, checkIn, checkOut, guests = 1, type, minPrice, maxPrice, amenities = [], take = 24, skip = 0 } = {}, db = prisma) {
  const dates = checkIn != null || checkOut != null
    ? validateStayDateRange(checkIn, checkOut)
    : null;
  const priceFilter = {
    ...(minPrice != null ? { gte: minPrice } : {}),
    ...(maxPrice != null ? { lte: maxPrice } : {}),
  };
  const ratePlanFilter = Object.keys(priceFilter).length ? { is: { nightlyPrice: priceFilter } } : { isNot: null };
  const where = {
    ...(productId ? { id: productId } : {}),
    isAvailable: true,
    ...(location ? { location: { contains: location, mode: "insensitive" } } : {}),
    accommodation: {
      type: type === "HOTEL" || type === "SHORT_STAY" ? type : { in: ["SHORT_STAY", "HOTEL"] }, maxGuests: { gte: guests },
      ...(amenities.length ? { amenities: { hasEvery: amenities } } : {}),
      units: { some: {
        isActive: true, ratePlan: ratePlanFilter,
      } },
    },
  };
  const products = await db.product.findMany({
    where,
    include: {
      accommodation: {
        include: {
          units: {
            where: { isActive: true, ratePlan: ratePlanFilter },
            include: { ratePlan: true },
            take: 20,
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    skip,
    take,
  });
  if (!dates || !products.length) return products;

  const unitIds = products.flatMap((product) => product.accommodation.units.map((unit) => unit.id));
  const availability = await getAvailableUnitsForRange(unitIds, dates.checkIn, dates.checkOut, db);
  return products.map((product) => ({
    ...product,
    accommodation: {
      ...product.accommodation,
      units: product.accommodation.units
        .map((unit) => ({ ...unit, roomsLeft: availability.get(unit.id) ?? 0 }))
        .filter((unit) => unit.roomsLeft > 0),
    },
  })).filter((product) => product.accommodation.units.length > 0);
}

export async function listStayBookingsForUser(userId, db = prisma) {
  return db.stayBooking.findMany({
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
}

export async function expireStayBooking(bookingId, db = prisma) {
  const result = await db.stayBooking.updateMany({ where: { id: bookingId, status: "PENDING", paymentReviewRequired: false, holdExpiresAt: { lte: new Date() } }, data: { status: "EXPIRED", holdExpiresAt: null } });
  if (result.count) await invalidateStaySearchCache();
  return result;
}

export async function sendStayBookingConfirmation(bookingId) {
  if (!process.env.RESEND_API_KEY) return { sent: 0, skipped: true };
  const booking = await prisma.stayBooking.findUnique({
    where: { id: bookingId },
    include: {
      guest: true,
      unit: {
        include: {
          accommodation: {
            include: {
              product: { include: { store: { include: { user: true } } } },
            },
          },
        },
      },
    },
  });
  if (!booking || booking.status !== "CONFIRMED") return { sent: 0, skipped: true };
  const property = booking.unit.accommodation.product;
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://nexaafriqa.com";
  const results = await sendBookingNotifications({
    bookingType: "stay",
    bookingId: booking.id,
    customerEmail: booking.guest?.email,
    customerName: booking.guest?.name,
    vendorEmail: property.store?.email || property.store?.user?.email,
    title: property.name,
    reference: booking.id,
    typeLabel: "Stay booking",
    dateLabel: `${booking.checkIn.toISOString().slice(0, 10)} to ${booking.checkOut.toISOString().slice(0, 10)} (${booking.nights} nights)`,
    amountLabel: `KES ${booking.totalPriceSnapshot}`,
    currency: booking.currency || "KES",
    paymentStatus: booking.status,
    customerUrl: `${baseUrl}/rentals/bookings`,
    vendorUrl: `${baseUrl}/vendor/stays`,
    adminUrl: `${baseUrl}/admin/orders`,
  });
  return { sent: results.filter((result) => result.sent).length, results };
}

export async function expireStayHolds({ db = prisma, now = new Date(), take = 50 } = {}) {
  const holds = await db.stayBooking.findMany({
    where: { status: "PENDING", paymentReviewRequired: false, holdExpiresAt: { lte: now } },
    select: { id: true }, orderBy: { holdExpiresAt: "asc" }, take,
  });
  if (!holds.length) return { expired: 0, hasMore: false };
  const result = await db.stayBooking.updateMany({
    where: { id: { in: holds.map(({ id }) => id) }, status: "PENDING", paymentReviewRequired: false, holdExpiresAt: { lte: now } },
    data: { status: "EXPIRED", holdExpiresAt: null },
  });
  if (result.count) await invalidateStaySearchCache();
  return { expired: result.count, hasMore: holds.length === take };
}

export async function reconcileStaleMpesaStayAttempts({ db = prisma, verifyPayment, now = new Date(), olderThanMs = 3 * 60 * 1000, take = 10 } = {}) {
  const cutoff = new Date(now.getTime() - olderThanMs);
  const attempts = await db.stayPaymentAttempt.findMany({
    where: {
      provider: "MPESA", status: { in: ["INITIATED", "PENDING"] }, providerReference: { not: null },
      createdAt: { lte: cutoff }, OR: [{ lastCheckedAt: null }, { lastCheckedAt: { lte: cutoff } }],
      booking: { status: "PENDING", paymentReviewRequired: false },
    },
    orderBy: { createdAt: "asc" }, take, select: { providerReference: true },
  });
  let checked = 0;
  for (const attempt of attempts) {
    await settleMpesaStayPayment(attempt.providerReference, null, { verifyPayment, db, now });
    checked += 1;
  }
  return { checked, hasMore: attempts.length === take };
}

export async function cancelStayBooking({ bookingId, userId, now = new Date(), db = prisma }) {
  if (!userId) throw new Error("AUTH_REQUIRED");
  const result = await db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw`SELECT "id" FROM "StayBooking" WHERE "id" = ${bookingId} FOR UPDATE`;
    if (!locked.length) throw new Error("BOOKING_NOT_FOUND");
    const booking = await tx.stayBooking.findUnique({
      where: { id: bookingId },
      include: {
        paymentAttempts: { select: { status: true } },
        refundRecord: true,
        unit: { include: { accommodation: { select: {
          timezone: true,
          checkInTime: true,
          product: { select: { store: { select: { userId: true } } } },
        } } } },
      },
    });
    if (!booking) throw new Error("BOOKING_NOT_FOUND");
    if (!isDateWithinStay(booking.checkIn, booking.checkOut, booking.checkIn)) throw new Error("INVALID_STAY_DATE_RANGE");
    const isGuest = booking.guestId === userId;
    const isHost = booking.unit.accommodation.product.store?.userId === userId;
    if (!isGuest && !isHost) throw new Error("FORBIDDEN");
    if (booking.status === "CANCELLED") {
      return { cancelled: false, alreadyCancelled: true, policy: booking.cancellationPolicySnapshot, refundRecord: booking.refundRecord };
    }
    if (!["PENDING", "CONFIRMED"].includes(booking.status)) throw new Error("BOOKING_NOT_CANCELLABLE");

    const policy = booking.cancellationPolicySnapshot;
    const isPaid = booking.status === "CONFIRMED";
    if (isPaid && isGuest && !isStayCancellationWithinPolicy({
      checkIn: booking.checkIn,
      checkInTime: booking.unit.accommodation.checkInTime,
      timeZone: booking.unit.accommodation.timezone,
      policy,
      now,
    })) throw new Error("CANCELLATION_WINDOW_CLOSED");

    if (!isPaid && (booking.paymentReviewRequired || booking.paymentAttempts.some(({ status }) => ["INITIATED", "PENDING", "REVIEW", "SUCCEEDED"].includes(status)))) {
      throw new Error("PAYMENT_STATUS_UNRESOLVED");
    }

    const updated = await tx.stayBooking.updateMany({
      where: { id: booking.id, status: booking.status, ...(booking.status === "PENDING" ? { paymentReviewRequired: false } : {}) },
      data: { status: "CANCELLED", holdExpiresAt: null },
    });
    if (!updated.count) throw new Error("BOOKING_STATE_CHANGED");

    let refundRecord = null;
    if (isPaid) {
      const amount = stayRefundAmountFromSnapshot(booking.totalPriceSnapshot);
      refundRecord = await tx.refundRecord.create({
        data: {
          bookingId: booking.id,
          amount,
          status: "REQUIRED",
          reason: isHost && !isGuest ? `Host cancellation; full refund under ${policy} policy` : `Guest cancellation; full refund under ${policy} policy`,
        },
      });
    }
    return { cancelled: true, policy, refundRecord };
  });
  if (result.cancelled) await invalidateStaySearchCache();
  return result;
}

export async function listRequiredStayRefunds({ take = 100, db = prisma } = {}) {
  const boundedTake = Math.max(1, Math.min(100, Number.isInteger(Number(take)) ? Number(take) : 100));
  return db.refundRecord.findMany({
    where: { status: "REQUIRED" },
    orderBy: { createdAt: "asc" },
    take: boundedTake,
    include: {
      booking: {
        include: {
          guest: { select: { id: true, name: true, email: true, phoneNumber: true } },
          unit: { include: { accommodation: { include: { product: { select: { id: true, name: true, location: true } } } } } },
          paymentAttempts: { where: { status: "SUCCEEDED" }, orderBy: { createdAt: "desc" }, take: 1, select: { provider: true, providerReference: true, paymentDestination: true, reference: true } },
        },
      },
    },
  });
}

export async function markStayRefundCompleted({ refundId, providerReference, note, adminId, now = new Date(), db = prisma }) {
  const cleanReference = typeof providerReference === "string" ? providerReference.trim() : "";
  const cleanNote = typeof note === "string" ? note.trim() : "";
  if (!refundId || !cleanReference || cleanReference.length > 160 || cleanNote.length < 8 || cleanNote.length > 2000) {
    throw new Error("REFUND_FIELDS_REQUIRED");
  }
  if (!adminId) throw new Error("ADMIN_REQUIRED");
  const result = await db.refundRecord.updateMany({
    where: { id: refundId, status: "REQUIRED" },
    data: { status: "COMPLETED", providerReference: cleanReference, adminNote: cleanNote, processedById: adminId, processedAt: now },
  });
  if (!result.count) throw new Error("REFUND_NOT_REQUIRED");
  return db.refundRecord.findUnique({ where: { id: refundId } });
}
