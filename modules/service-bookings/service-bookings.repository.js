import prisma from "@/lib/prisma";

const paymentMethodForReference = (reference) => reference?.startsWith("SBP-PP-")
  ? "PESAPAL"
  : reference?.startsWith("SBP-MP-")
    ? "MPESA"
    : reference?.startsWith("SBP-PH-")
      ? "PAYHERO"
      : "UNKNOWN";

export function listServiceBookings(userId, status, storeId) {
  const sellerScope = storeId ? { storeId } : { sellerId: userId };
  return prisma.serviceBooking.findMany({ where: { OR: [{ buyerId: userId }, sellerScope], ...(status ? { status } : {}) }, take: 50, orderBy: { createdAt: "desc" }, include: {
    product: { select: { id: true, name: true, images: true } }, store: { select: { id: true, name: true } }, milestones: { orderBy: { createdAt: "asc" } }, payments: { orderBy: { createdAt: "desc" } },
  } });
}
export function findBookableService(id) { return prisma.product.findUnique({ where: { id }, include: { store: { select: { id: true, userId: true, isActive: true } } } }); }
export async function upsertServiceBooking(idempotencyKey, data) {
  const booking = await prisma.serviceBooking.upsert({ where: { idempotencyKey }, update: {}, create: data });
  if (booking.buyerId !== data.buyerId || booking.productId !== data.productId) throw new Error("BOOKING_INPUT_REQUIRED");
  return booking;
}
// All booking/payment mutations take the same lock, including cancellations.
async function lockBooking(tx, id) {
  await tx.$queryRaw`SELECT "id" FROM "ServiceBooking" WHERE "id" = ${id} FOR UPDATE`;
}
export function transitionServiceBooking(id, currentStatus, data) {
  return prisma.$transaction(async (tx) => {
    await lockBooking(tx, id);
    if (data.status === "CANCELLED") {
      const money = await tx.serviceBookingPayment.count({ where: { bookingId: id, status: { in: ["PROCESSING", "COMPLETED", "REQUIRES_REVIEW"] } } });
      if (money) throw new Error("PAYMENT_REQUIRES_RESOLUTION");
    }
    const claimed = await tx.serviceBooking.updateMany({ where: { id, status: currentStatus }, data });
    if (!claimed.count) throw new Error("BOOKING_STATE_CHANGED");
    return tx.serviceBooking.findUnique({ where: { id } });
  });
}
export function findServiceBooking(id) { return prisma.serviceBooking.findUnique({ where: { id } }); }
export function findServiceBookingForPayment(id) {
  return prisma.serviceBooking.findUnique({ where: { id }, include: { payments: true, buyer: { select: { email: true } } } });
}
export function reserveServiceBookingPayment({ bookingId, buyerId, type, reference, now }) {
  return prisma.$transaction(async (tx) => {
    await lockBooking(tx, bookingId);
    const booking = await tx.serviceBooking.findFirst({ where: { id: bookingId, buyerId } });
    if (!booking) throw new Error("BOOKING_NOT_FOUND");
    const expectedStatus = type === "DEPOSIT" ? "DEPOSIT_PENDING" : "BALANCE_PENDING";
    if (booking.status !== expectedStatus) throw new Error("PAYMENT_NOT_DUE");
    if (type === "BALANCE" && (!booking.workAcceptedAt || !await tx.serviceBookingPayment.findFirst({ where: { bookingId, type: "DEPOSIT", status: "COMPLETED" } }))) throw new Error("PAYMENT_NOT_DUE");
    const amount = type === "DEPOSIT" ? booking.depositAmount : Number(booking.quotedAmount) - Number(booking.depositAmount);
    if (!Number.isInteger(Number(amount)) || Number(amount) < 10) throw new Error("INVALID_PAYMENT_AMOUNT");
    const existing = await tx.serviceBookingPayment.findFirst({ where: { bookingId, type, status: { in: ["COMPLETED", "PROCESSING", "REQUIRES_REVIEW"] } } });
    if (existing?.status === "COMPLETED") throw new Error("PAYMENT_ALREADY_COMPLETED");
    if (existing) throw new Error("PAYMENT_ALREADY_PROCESSING");
    const payment = await tx.serviceBookingPayment.create({
      data: { bookingId, type, amount, status: "PROCESSING", payheroReference: reference, initiatedAt: now },
    });
    return { payment, booking };
  });
}
export function failServiceBookingPayment(id, reference) {
  return prisma.serviceBookingPayment.updateMany({ where: { id, payheroReference: reference, status: "PROCESSING" }, data: { status: "FAILED" } });
}
export function settleServiceBookingPayment(references, amount, receipt, phone) {
  // Safaricom callback metadata uses a numeric PhoneNumber; Prisma stores text.
  receipt = receipt == null ? "" : String(receipt).trim();
  phone = phone == null ? "" : String(phone).trim();
  const referenceList = [...new Set((Array.isArray(references) ? references : [references]).filter(Boolean))];
  return prisma.$transaction(async (tx) => {
    const payment = await tx.serviceBookingPayment.findFirst({
      where: { payheroReference: { in: referenceList } },
      include: { booking: { select: { id: true, status: true, sellerId: true } } },
    });
    if (!payment) return { settled: false, notFound: true };
    await lockBooking(tx, payment.bookingId);
    const current = await tx.serviceBookingPayment.findUnique({ where: { id: payment.id } });
    if (["COMPLETED", "REQUIRES_REVIEW"].includes(current.status)) return { settled: false, alreadyPaid: true };
    if (amount == null || !Number.isFinite(Number(amount)) || Math.round(Number(amount) * 100) !== Math.round(Number(payment.amount) * 100)) return { settled: false, amountMismatch: true };
    if (!receipt) return { settled: false, missingReceipt: true };
    const now = new Date();
    const bookingStatus = payment.type === "DEPOSIT" ? "DEPOSIT_PENDING" : "BALANCE_PENDING";
    const nextBookingStatus = payment.type === "DEPOSIT" ? "CONFIRMED" : "COMPLETED";
    const booking = await tx.serviceBooking.findUnique({ where: { id: payment.bookingId } });
    const otherPayment = await tx.serviceBookingPayment.findFirst({ where: { bookingId: payment.bookingId, type: payment.type, id: { not: payment.id }, status: { in: ["COMPLETED", "PROCESSING", "REQUIRES_REVIEW"] } } });
    // A late payment after cancellation/dispute or another attempt needs reconciliation,
    // not a lost receipt or a second credit to the seller.
    if (booking.status !== bookingStatus || otherPayment) {
      await tx.serviceBookingPayment.update({ where: { id: payment.id }, data: { status: "REQUIRES_REVIEW", paidAt: now, callbackProcessedAt: now, providerReceipt: receipt, providerPhone: phone || null } });
      return { settled: false, requiresReview: true, bookingId: payment.bookingId };
    }
    const claimed = await tx.serviceBookingPayment.updateMany({
      where: { id: payment.id, status: { in: ["PROCESSING", "FAILED"] }, callbackProcessedAt: null },
      data: { status: "COMPLETED", paidAt: now, callbackProcessedAt: now, providerReceipt: receipt || undefined, providerPhone: phone || undefined },
    });
    if (!claimed.count) return { settled: false, alreadyPaid: true };
    const bookingUpdate = await tx.serviceBooking.updateMany({ where: { id: payment.bookingId, status: bookingStatus }, data: { status: nextBookingStatus, ...(payment.type === "BALANCE" ? { completedAt: now } : {}) } });
    if (!bookingUpdate.count) throw new Error("BOOKING_STATE_CHANGED");
    const sellerNet = Number(payment.amount);
    await tx.vendorBalance.upsert({
      where: { userId: payment.booking.sellerId },
      create: { userId: payment.booking.sellerId, balance: sellerNet, heldAmount: 0 },
      update: { balance: { increment: sellerNet } },
    });
    const paymentMethod = paymentMethodForReference(payment.payheroReference);
    await tx.sellerLedgerEntry.createMany({
      data: [{ userId: payment.booking.sellerId, entryType: "EARNING", amount: payment.amount, referenceType: "SERVICE_BOOKING_PAYMENT", referenceId: payment.id, metadata: { bookingId: payment.bookingId, installment: payment.type, paymentMethod } }],
      skipDuplicates: true,
    });
    return { settled: true, bookingId: payment.bookingId, paymentType: payment.type };
  });
}
export function failServiceBookingPaymentByReference(references) {
  const referenceList = [...new Set((Array.isArray(references) ? references : [references]).filter(Boolean))];
  return prisma.serviceBookingPayment.updateMany({ where: { payheroReference: { in: referenceList }, status: "PROCESSING" }, data: { status: "FAILED" } });
}

export function saveServiceBookingProviderReference(id, reference) {
  return prisma.serviceBookingPayment.update({ where: { id }, data: { providerReference: reference } });
}
export function findServiceBookingPaymentByReferences(references) {
  const values = references.filter((value) => typeof value === "string" && value);
  return prisma.serviceBookingPayment.findFirst({ where: { OR: [{ payheroReference: { in: values } }, { providerReference: { in: values } }] } });
}

export async function listServiceBookingPaymentReviews(limit = 100) {
  const take = Math.min(Math.max(Number(limit) || 100, 1), 100);
  const where = { status: "REQUIRES_REVIEW" };
  const [payments, total] = await Promise.all([
    prisma.serviceBookingPayment.findMany({
      where,
      take,
      orderBy: { updatedAt: "asc" },
      include: {
        review: true,
        booking: {
          include: {
            product: { select: { id: true, name: true } },
            store: { select: { id: true, name: true } },
            buyer: { select: { id: true, name: true, email: true } },
            seller: { select: { id: true, name: true, email: true } },
            payments: { select: { id: true, type: true, amount: true, status: true, providerReceipt: true, paidAt: true } },
          },
        },
      },
    }),
    prisma.serviceBookingPayment.count({ where }),
  ]);
  return { payments, total };
}

export function listRecentServiceBookingPaymentResolutions(limit = 25) {
  const take = Math.min(Math.max(Number(limit) || 25, 1), 100);
  return prisma.serviceBookingPaymentReview.findMany({
    take,
    orderBy: { createdAt: "desc" },
    include: {
      payment: {
        include: {
          booking: {
            include: {
              product: { select: { name: true } },
              store: { select: { name: true } },
            },
          },
        },
      },
    },
  });
}

export function resolveServiceBookingPaymentReview({ paymentId, adminId, action, note, refundReference }) {
  return prisma.$transaction(async (tx) => {
    const initial = await tx.serviceBookingPayment.findUnique({ where: { id: paymentId }, select: { bookingId: true } });
    if (!initial) throw new Error("PAYMENT_NOT_FOUND");
    await lockBooking(tx, initial.bookingId);
    const payment = await tx.serviceBookingPayment.findUnique({
      where: { id: paymentId },
      include: { booking: { select: { id: true, status: true, sellerId: true } }, review: true },
    });
    if (!payment || payment.status !== "REQUIRES_REVIEW" || payment.review) throw new Error("PAYMENT_NOT_REVIEWABLE");

    if (action === "CREDIT_SELLER") {
      if (!payment.providerReceipt || !payment.paidAt) throw new Error("PAYMENT_NOT_VERIFIED");
      const competingPayment = await tx.serviceBookingPayment.findFirst({
        where: {
          bookingId: payment.bookingId,
          type: payment.type,
          id: { not: payment.id },
          status: { in: ["PROCESSING", "COMPLETED", "REQUIRES_REVIEW"] },
        },
        select: { id: true, status: true },
      });
      if (competingPayment) throw new Error("INSTALLMENT_HAS_OTHER_ACTIVE_PAYMENT");
      const completed = await tx.serviceBookingPayment.updateMany({
        where: { id: payment.id, status: "REQUIRES_REVIEW" },
        data: { status: "COMPLETED" },
      });
      if (!completed.count) throw new Error("PAYMENT_NOT_REVIEWABLE");
      const expectedStatus = payment.type === "DEPOSIT" ? "DEPOSIT_PENDING" : "BALANCE_PENDING";
      const nextStatus = payment.type === "DEPOSIT" ? "CONFIRMED" : "COMPLETED";
      if (payment.booking.status === expectedStatus) {
        const bookingUpdate = await tx.serviceBooking.updateMany({
          where: { id: payment.bookingId, status: expectedStatus },
          data: { status: nextStatus, ...(payment.type === "BALANCE" ? { completedAt: new Date() } : {}) },
        });
        if (!bookingUpdate.count) throw new Error("BOOKING_STATE_CHANGED");
      }
      const ledger = await tx.sellerLedgerEntry.createMany({
        data: [{
          userId: payment.booking.sellerId,
          entryType: "EARNING",
          amount: payment.amount,
          referenceType: "SERVICE_BOOKING_PAYMENT",
          referenceId: payment.id,
          metadata: { bookingId: payment.bookingId, installment: payment.type, paymentMethod: paymentMethodForReference(payment.payheroReference), adminResolution: true },
        }],
        skipDuplicates: true,
      });
      if (ledger.count) {
        await tx.vendorBalance.upsert({
          where: { userId: payment.booking.sellerId },
          create: { userId: payment.booking.sellerId, balance: payment.amount, heldAmount: 0 },
          update: { balance: { increment: payment.amount } },
        });
      }
    } else if (action === "REFUND_CONFIRMED") {
      const refunded = await tx.serviceBookingPayment.updateMany({
        where: { id: payment.id, status: "REQUIRES_REVIEW" },
        data: { status: "REFUNDED" },
      });
      if (!refunded.count) throw new Error("PAYMENT_NOT_REVIEWABLE");
    } else {
      throw new Error("INVALID_REVIEW_ACTION");
    }

    const review = await tx.serviceBookingPaymentReview.create({
      data: { paymentId: payment.id, adminId, action, note, refundReference: refundReference || null },
    });
    return { review, paymentId: payment.id, bookingId: payment.bookingId, action };
  });
}
