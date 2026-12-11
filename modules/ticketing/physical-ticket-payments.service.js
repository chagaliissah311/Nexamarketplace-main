import prisma from "@/lib/prisma";
import {
  getPayHeroTransactionStatus,
  initiatePayHeroPayment,
  validatePayHeroPayment,
} from "@/lib/payhero";
import { captureMessage } from "@/lib/sentry";
import { sendBookingNotifications } from "@/modules/notifications";
import { createTicketQrCode } from "@/lib/ticketQr";


const PAYHERO_SUCCESS = new Set(["SUCCESS", "SUCCESSFUL", "COMPLETED"]);
const PAYHERO_FAILURE = new Set(["FAILED", "FAILURE"]);
const PAYHERO_CANCELLED = new Set(["CANCELLED", "CANCELED"]);
const ACTIVE_ATTEMPT_STATUSES = ["INITIATED", "QUEUED"];
const MAX_RECONCILE_BATCH = 10;

export function readPhysicalTicketPayHeroPayload(payload) {
  const response = payload?.response || payload?.data || payload || {};
  return {
    externalReference: response.ExternalReference || response.external_reference || payload?.external_reference || null,
    providerReference: response.reference || response.Reference || payload?.reference || null,
    status: String(response.Status || response.status || payload?.status || "").toUpperCase(),
    amount: response.Amount ?? response.amount ?? null,
    receipt: response.MpesaReceiptNumber || response.provider_reference || payload?.MpesaReceiptNumber || null,
    resultCode: response.ResultCode ?? response.result_code ?? null,
    resultDesc: response.ResultDesc || response.ResultDescription || response.result_desc || null,
    checkoutRequestId: response.CheckoutRequestID || response.checkout_request_id || payload?.CheckoutRequestID || null,
  };
}

function isProviderSuccess(payload) {
  const response = payload?.response || payload?.data || payload || {};
  const status = String(response.Status || response.status || "").toUpperCase();
  return PAYHERO_SUCCESS.has(status) && response.success !== false;
}

function numberEquals(left, right) {
  const a = Number(left);
  const b = Number(right);
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < 0.005;
}

function ticketPrice(ticket) {
  const value = ticket.physicalBatch?.tierPriceKes ?? ticket.tier?.price;
  const amount = Number(value);
  if (!Number.isInteger(amount) || amount < 10) throw new Error("PHYSICAL_TICKET_PRICE_INVALID");
  return amount;
}

export async function getPhysicalTicketPublicSummary(shortCode, { db = prisma } = {}) {
  const normalizedShortCode = String(shortCode || "").trim().toUpperCase();
  if (!/^CGT-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(normalizedShortCode)) return null;
  const ticket = await db.ticket.findUnique({
    where: { shortCode: normalizedShortCode },
    select: {
      shortCode: true,
      paymentStatus: true,
      voidedAt: true,
      physicalBatch: {
        select: {
          tierPriceKes: true,
          batchNumber: true,
          voidedAt: true,
          status: true,
        },
      },
      status: true,
      tier: { select: { name: true, price: true } },
      event: { select: { title: true, venue: true, startsAt: true } },
    },
  });
  if (
    !ticket
    || ticket.paymentStatus == null
    || !ticket.physicalBatch
    || ticket.physicalBatch.status !== "READY"
    || ticket.status !== "ACTIVE"
  ) return null;

  const amountKes = Number(ticket.physicalBatch.tierPriceKes ?? ticket.tier?.price);
  return {
    shortCode: ticket.shortCode,
    qrCode: await createTicketQrCode(ticket.shortCode),
    paymentStatus: ticket.paymentStatus,
    isVoided: Boolean(ticket.voidedAt || ticket.physicalBatch.voidedAt || ticket.paymentStatus === "VOID"),
    amountKes: Number.isFinite(amountKes) ? amountKes : null,
    tierName: ticket.tier?.name || "",
    event: {
      title: ticket.event.title,
      venue: ticket.event.venue,
      startsAt: ticket.event.startsAt.toISOString(),
    },
  };
}

function auditMeta(ticket, additions = {}) {
  return {
    ticketCode: ticket.ticketCode,
    shortCode: ticket.shortCode,
    batchNumber: ticket.physicalBatch?.batchNumber ?? null,
    ...additions,
  };
}

async function writeAudit(tx, ticket, type, additions = {}) {
  await tx.physicalTicketAudit.create({
    data: {
      ticketId: ticket.id,
      batchId: ticket.physicalBatchId,
      type,
      meta: auditMeta(ticket, additions),
    },
  });
}

export async function createPhysicalTicketPaymentAttempt({
  ticketId,
  phone,
  db = prisma,
  now = new Date(),
}) {
  return db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw`
      SELECT "id" FROM "Ticket" WHERE "id" = ${ticketId} FOR UPDATE
    `;
    if (!locked.length) throw new Error("PHYSICAL_TICKET_NOT_FOUND");
    const ticket = await tx.ticket.findUnique({
      where: { id: ticketId },
      include: { physicalBatch: true, tier: { select: { id: true, price: true } } },
    });
    if (!ticket) throw new Error("PHYSICAL_TICKET_NOT_FOUND");
    if (ticket.status !== "ACTIVE" || ticket.physicalBatch?.status !== "READY") {
      throw new Error("PHYSICAL_TICKET_NOT_AVAILABLE");
    }
    if (ticket.paymentStatus === "PAID") throw new Error("PHYSICAL_TICKET_ALREADY_PAID");
    if (ticket.paymentStatus === "VOID") throw new Error("PHYSICAL_TICKET_VOID");
    if (ticket.paymentStatus == null || !ticket.shortCode) throw new Error("PHYSICAL_TICKET_NOT_PAY_FIRST");
    if (ticket.paymentStatus !== "UNPAID") throw new Error("PHYSICAL_TICKET_PAYMENT_PENDING");

    const recent = await tx.physicalTicketPaymentAttempt.findFirst({
      where: {
        ticketId,
        status: { in: ACTIVE_ATTEMPT_STATUSES },
        createdAt: { gt: new Date(now.getTime() - 90_000) },
      },
      select: { id: true },
    });
    if (recent) throw new Error("PHYSICAL_TICKET_PAYMENT_PENDING");

    const amountKes = ticketPrice(ticket);
    const attempt = await tx.physicalTicketPaymentAttempt.create({
      data: { ticketId, phone, amountKes, status: "INITIATED" },
    });
    await tx.ticket.updateMany({
      where: { id: ticketId, paymentStatus: "UNPAID", voidedAt: null },
      data: { paymentStatus: "PENDING" },
    });
    await writeAudit(tx, ticket, "ATTEMPT_INITIATED", { attemptId: attempt.id });
    return { attempt, ticket, amountKes };
  });
}

async function failAttempt(attemptId, status, resultDesc, { db = prisma, now = new Date() } = {}) {
  return db.$transaction(async (tx) => {
    const attempt = await tx.physicalTicketPaymentAttempt.findUnique({
      where: { id: attemptId },
      include: { ticket: { include: { physicalBatch: true, tier: { select: { id: true, price: true } } } } },
    });
    if (!attempt || attempt.status === "SUCCESS") return { handled: Boolean(attempt), settled: false };
    const updated = await tx.physicalTicketPaymentAttempt.updateMany({
      where: { id: attemptId, status: { in: ACTIVE_ATTEMPT_STATUSES } },
      data: { status, resultDesc, completedAt: now },
    });
    if (!updated.count) return { handled: true, settled: false };
    if (!attempt.ticket) return { handled: true, settled: false, status };
    const successfulAttempt = await tx.physicalTicketPaymentAttempt.findFirst({
      where: { ticketId: attempt.ticketId, status: "SUCCESS" },
      select: { id: true },
    });
    if (!successfulAttempt) {
      await tx.ticket.updateMany({
        where: { id: attempt.ticketId, paymentStatus: "PENDING", voidedAt: null },
        data: { paymentStatus: "UNPAID" },
      });
    }
    const type = status === "CANCELLED" ? "ATTEMPT_CANCELLED" : status === "TIMEOUT" ? "ATTEMPT_TIMEOUT" : "ATTEMPT_FAILED";
    await writeAudit(tx, attempt.ticket, type, { attemptId });
    return { handled: true, settled: false, status };
  });
}

async function verifyAttempt(attemptId, { db = prisma, getStatus = getPayHeroTransactionStatus, now = new Date() } = {}) {
  const attempt = await db.physicalTicketPaymentAttempt.findUnique({
    where: { id: attemptId },
    include: { ticket: { include: { physicalBatch: true, tier: { select: { id: true, price: true } } } } },
  });
  if (!attempt) return { handled: false, settled: false, status: "UNKNOWN" };
  if (!attempt.ticket) return { handled: true, settled: false, status: "TICKET_MISSING" };
  if (attempt.status === "SUCCESS" || attempt.ticket.paymentStatus === "PAID") {
    return { handled: true, settled: false, alreadyPaid: true };
  }
  if (!attempt.payheroReference) return { handled: true, settled: false, status: "PENDING" };

  let verified;
  try {
    verified = await getStatus(attempt.payheroReference);
  } catch (error) {
    if (error?.status === 404) return { handled: true, settled: false, status: "PENDING" };
    throw error;
  }
  const verifiedData = verified?.response || verified?.data || verified || {};
  const status = String(verifiedData.Status || verifiedData.status || "").toUpperCase();
  if (PAYHERO_FAILURE.has(status)) return failAttempt(attemptId, "FAILED", "PayHero confirmed payment failure.", { db, now });
  if (PAYHERO_CANCELLED.has(status)) return failAttempt(attemptId, "CANCELLED", "PayHero confirmed payment cancellation.", { db, now });
  if (!isProviderSuccess(verified)) {
    return { handled: true, settled: false, status: status || "PENDING" };
  }

  const verifiedReference = verifiedData.reference || verifiedData.Reference;
  if (verifiedReference && String(verifiedReference) !== String(attempt.payheroReference)) {
    return { handled: true, settled: false, status: "REFERENCE_MISMATCH" };
  }

  const callback = readPhysicalTicketPayHeroPayload(attempt.rawCallback);
  if (callback.providerReference && callback.providerReference !== attempt.payheroReference) {
    return { handled: true, settled: false, status: "CALLBACK_PROVIDER_REFERENCE_MISMATCH" };
  }
  const verifiedAmount = verifiedData.Amount ?? verifiedData.amount;
  const amountKes = Number(attempt.amountKes);
  if ((verifiedAmount != null && !numberEquals(verifiedAmount, amountKes)) || !numberEquals(amountKes, ticketPrice(attempt.ticket))) {
    return { handled: true, settled: false, status: "AMOUNT_MISMATCH" };
  }
  const verifiedReceipt = verifiedData.MpesaReceiptNumber || verifiedData.provider_reference || callback.receipt;
  if (!verifiedReceipt) return { handled: true, settled: false, status: "RECEIPT_MISSING" };

  try {
    const result = await db.$transaction(async (tx) => {
      const locked = await tx.$queryRaw`
        SELECT "id" FROM "Ticket" WHERE "id" = ${attempt.ticketId} FOR UPDATE
      `;
      if (!locked.length) return { handled: true, settled: false, status: "TICKET_MISSING" };
      const fresh = await tx.physicalTicketPaymentAttempt.findUnique({
        where: { id: attemptId },
        include: { ticket: { include: { physicalBatch: true, tier: { select: { id: true, price: true } } } } },
      });
      if (!fresh || fresh.status === "SUCCESS" || fresh.ticket.paymentStatus === "PAID") {
        return { handled: true, settled: false, alreadyPaid: true };
      }
      if (fresh.ticket.paymentStatus !== "PENDING" || fresh.ticket.voidedAt) {
        return { handled: true, settled: false, status: "TICKET_NOT_PAYABLE" };
      }
      const receiptUsed = await tx.physicalTicketPaymentAttempt.findFirst({
        where: { mpesaReceipt: verifiedReceipt, id: { not: attemptId } },
        select: { id: true },
      });
      if (receiptUsed) {
        captureMessage("Duplicate physical ticket payment receipt detected", "error", { source: "physical-ticket-payment-verification" });
        return { handled: true, settled: false, status: "RECEIPT_ALREADY_USED" };
      }
      const paid = await tx.ticket.updateMany({
        where: { id: fresh.ticketId, paymentStatus: "PENDING", voidedAt: null },
        data: {
          paymentStatus: "PAID",
          paymentMethod: "MPESA",
          paidAt: now,
          mpesaReceipt: verifiedReceipt,
        },
      });
      if (paid.count !== 1) return { handled: true, settled: false, status: "TICKET_STATE_CHANGED" };
      const attemptUpdated = await tx.physicalTicketPaymentAttempt.updateMany({
        where: { id: attemptId, status: { in: ACTIVE_ATTEMPT_STATUSES } },
        data: { status: "SUCCESS", mpesaReceipt: verifiedReceipt, completedAt: now, resultDesc: null },
      });
      if (attemptUpdated.count !== 1) throw new Error("PHYSICAL_TICKET_ATTEMPT_STATE_CHANGED");
      await writeAudit(tx, fresh.ticket, "ATTEMPT_SUCCESS", { attemptId });
      await writeAudit(tx, fresh.ticket, "PAID_MPESA", { attemptId });
      return { handled: true, settled: true, status: "SUCCESS" };
    });
    if (result.settled) {
      const ticket = await db.ticket.findUnique({
        where: { id: attempt.ticketId },
        include: { event: { include: { store: { include: { user: true } } } }, tier: true, physicalBatch: true, user: true },
      });
      if (ticket) {
        const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://nexaafriqa.com";
        await sendBookingNotifications({
          bookingType: "physical-ticket",
          bookingId: ticket.ticketCode,
          customerEmail: ticket.attendeeEmail || ticket.user?.email,
          customerName: ticket.attendeeName || ticket.user?.name,
          vendorEmail: ticket.event?.store?.email || ticket.event?.store?.user?.email,
          title: ticket.event?.title || "Physical event ticket",
          reference: ticket.ticketCode,
          typeLabel: "Physical ticket",
          dateLabel: ticket.event?.startsAt ? new Date(ticket.event.startsAt).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" }) : "To be confirmed",
          amountLabel: ticket.physicalBatch?.tierPriceKes != null ? `KES ${ticket.physicalBatch.tierPriceKes}` : "Paid",
          currency: "KES",
          paymentStatus: "PAID",
          qrCodeUrl: `${baseUrl}/api/tickets/qr/${encodeURIComponent(ticket.shortCode || ticket.ticketCode)}`,
          customerUrl: ticket.shortCode ? `${baseUrl}/t/${encodeURIComponent(ticket.shortCode)}` : (ticket.userId ? `${baseUrl}/access?ticket=${encodeURIComponent(ticket.ticketCode)}` : `${baseUrl}/guest/tickets`),
          vendorUrl: `${baseUrl}/organizer/dashboard`,
          adminUrl: `${baseUrl}/admin/orders`,
        });
      }
    }
    return result;
  } catch (error) {
    if (error?.code === "P2002") {
      captureMessage("Duplicate physical ticket payment receipt constraint hit", "error", { source: "physical-ticket-payment-verification" });
      return { handled: true, settled: false, status: "RECEIPT_ALREADY_USED" };
    }
    throw error;
  }
}

export async function initiatePhysicalTicketPayment({
  shortCode,
  phone,
  callbackUrl,
  db = prisma,
  initiate = initiatePayHeroPayment,
  now = new Date(),
}) {
  const normalizedShortCode = String(shortCode || "").trim().toUpperCase();
  if (!/^CGT-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(normalizedShortCode)) {
    throw new Error("PHYSICAL_TICKET_NOT_FOUND");
  }
  const ticketRecord = await db.ticket.findUnique({
    where: { shortCode: normalizedShortCode },
    include: { physicalBatch: true, tier: { select: { id: true, price: true } } },
  });
  if (!ticketRecord) throw new Error("PHYSICAL_TICKET_NOT_FOUND");
  if (ticketRecord.paymentStatus === "PAID") throw new Error("PHYSICAL_TICKET_ALREADY_PAID");
  if (ticketRecord.paymentStatus === "VOID") throw new Error("PHYSICAL_TICKET_VOID");
  if (ticketRecord.paymentStatus == null || !ticketRecord.shortCode) throw new Error("PHYSICAL_TICKET_NOT_PAY_FIRST");
  if (ticketRecord.paymentStatus !== "UNPAID") throw new Error("PHYSICAL_TICKET_PAYMENT_PENDING");
  const amountKes = ticketPrice(ticketRecord);
  const { normalizedPhone } = validatePayHeroPayment({ amount: amountKes, phone });
  const { attempt, amountKes: savedAmount } = await createPhysicalTicketPaymentAttempt({
    ticketId: ticketRecord.id,
    phone: normalizedPhone,
    db,
    now,
  });

  try {
    const result = await initiate({
      amount: savedAmount,
      phone: normalizedPhone,
      reference: attempt.id,
      callbackUrl,
    });
    const updated = await db.$transaction(async (tx) => {
      const saved = await tx.physicalTicketPaymentAttempt.updateMany({
        where: { id: attempt.id, status: "INITIATED" },
        data: {
          status: "QUEUED",
          payheroReference: result.reference,
          checkoutRequestId: result.CheckoutRequestID || null,
        },
      });
      if (!saved.count) throw new Error("PHYSICAL_TICKET_ATTEMPT_STATE_CHANGED");
      const freshTicket = await tx.ticket.findUnique({
        where: { id: ticketRecord.id },
        include: { physicalBatch: true, tier: { select: { id: true, price: true } } },
      });
      await writeAudit(tx, freshTicket, "ATTEMPT_QUEUED", { attemptId: attempt.id });
      return saved.count;
    });
    if (updated !== 1) throw new Error("PHYSICAL_TICKET_ATTEMPT_STATE_CHANGED");
    return { attemptId: attempt.id, status: "PENDING" };
  } catch (error) {
    await failAttempt(attempt.id, "FAILED", "PayHero could not start the payment.", { db, now });
    throw error;
  }
}

export async function storePhysicalTicketCallback(payload, { db = prisma } = {}) {
  const callback = readPhysicalTicketPayHeroPayload(payload);
  if (!callback.externalReference || String(callback.externalReference).length > 128) {
    return { handled: false, reason: "UNKNOWN_REFERENCE" };
  }
  const attempt = await db.physicalTicketPaymentAttempt.findUnique({
    where: { id: String(callback.externalReference) },
    select: { id: true, status: true, payheroReference: true, ticket: { select: { paymentStatus: true } } },
  });
  if (!attempt) return { handled: false, reason: "UNKNOWN_REFERENCE" };
  if (callback.providerReference && callback.providerReference !== attempt.payheroReference) {
    return { handled: false, reason: "PAYHERO_REFERENCE_MISMATCH" };
  }
  if (attempt.status === "SUCCESS" || attempt.ticket?.paymentStatus === "PAID") {
    return { handled: true, attemptId: attempt.id, alreadyPaid: true };
  }
  await db.physicalTicketPaymentAttempt.update({
    where: { id: attempt.id },
    data: { rawCallback: payload },
  });
  return { handled: true, attemptId: attempt.id };
}

export async function verifyPhysicalTicketPaymentAttempt(attemptId, options = {}) {
  if (!String(attemptId || "").trim()) return { handled: false, status: "UNKNOWN" };
  return verifyAttempt(String(attemptId), options);
}

export async function reconcileStalePhysicalTicketPayments({
  db = prisma,
  getStatus = getPayHeroTransactionStatus,
  now = new Date(),
  take = MAX_RECONCILE_BATCH,
} = {}) {
  const safeTake = Math.min(Math.max(Number(take) || MAX_RECONCILE_BATCH, 1), MAX_RECONCILE_BATCH);
  const attempts = await db.physicalTicketPaymentAttempt.findMany({
    where: {
      status: "QUEUED",
      createdAt: { lte: new Date(now.getTime() - 2 * 60_000) },
    },
    orderBy: { createdAt: "asc" },
    take: safeTake,
    select: { id: true, createdAt: true },
  });
  let checked = 0;
  for (const attempt of attempts) {
    const verification = await verifyAttempt(attempt.id, { db, getStatus, now });
    const unresolvedStatus = ["PENDING", "QUEUED", "UNKNOWN"].includes(String(verification.status || "").toUpperCase());
    if (
      !verification.settled
      && unresolvedStatus
      && attempt.createdAt <= new Date(now.getTime() - 30 * 60_000)
    ) {
      await failAttempt(attempt.id, "TIMEOUT", "Payment attempt timed out.", { db, now });
    }
    checked += 1;
  }
  return { checked, hasMore: attempts.length === safeTake };
}
