import { randomUUID } from "node:crypto";
import { consumeTicket, createPhysicalTicketBatch, deleteOrganizerPhysicalTicketRecord, findCheckInActor, findEventForPhysicalIssuance, findEventOperations, findEventTicketSheet, findOrganizerTicket, findOwnedTicket, findPhysicalTicketBatch, findPhysicalTicketBatchByRequest, findPhysicalTicketForRecheck, findTicketForCheckIn, findTicketRecipient, markPhysicalTicketBatchReady, markPhysicalTicketCashPaidRecord, markTicketResent, readAdminTickets, readPhysicalTicketMoneyReport, recordPhysicalTicketScanAudit, transferTicket, voidPhysicalTicketBatchRecord, voidPhysicalTicketRecord } from "./ticketing.repository.js";
import { sendTicketEmail } from "@/lib/ticketEmail";
import { createTicketQrCode } from "@/lib/ticketQr";
import { createPhysicalTicketShortCodes } from "./physical-ticket-codes.js";
import { verifyPhysicalTicketPaymentAttempt } from "./physical-ticket-payments.service.js";
import prisma from "@/lib/prisma";
import { sendBookingNotifications } from "@/modules/notifications";

export function canCheckInTicket(actor, ticket, userId) {
  return actor?.role === "ADMIN" || ticket?.event?.store?.userId === userId || Boolean(ticket?.event?.staff?.length);
}

export async function checkInTicket(userId, ticketCode, expectedEventId) {
  const normalizedCode = String(ticketCode || "").trim();
  if (!normalizedCode) throw new Error("TICKET_CODE_REQUIRED");
  let lookupCode = normalizedCode;
  if (process.env.PHYSICAL_TICKETS_ENABLED === "true") {
    try {
      const url = /^https?:\/\//i.test(normalizedCode)
        ? new URL(normalizedCode)
        : normalizedCode.startsWith("/t/")
          ? new URL(normalizedCode, "https://nexaafriqa.com")
          : null;
      if (url) {
        const match = url.pathname.match(/^\/t\/([^/]+)\/?$/)
          || url.pathname.match(/^\/check-in\/([^/]+)\/?$/);
        lookupCode = match ? decodeURIComponent(match[1]) : "";
      }
    } catch {
      lookupCode = "";
    }
    if (/^CGT[A-HJ-NP-Z2-9]{8}$/i.test(lookupCode.replace(/-/g, "").toUpperCase())) {
      const compact = lookupCode.replace(/-/g, "").toUpperCase();
      lookupCode = `CGT-${compact.slice(3, 7)}-${compact.slice(7)}`;
    } else if (/^[A-HJ-NP-Z2-9]{8}$/i.test(lookupCode)) {
      lookupCode = `CGT-${lookupCode.slice(0, 4).toUpperCase()}-${lookupCode.slice(4).toUpperCase()}`;
    }
  }
  const [ticket, actor] = await Promise.all([
    findTicketForCheckIn(lookupCode || normalizedCode, userId),
    findCheckInActor(userId),
  ]);
  if (!ticket) {
    await recordPhysicalTicketScanAudit(lookupCode || normalizedCode, "SCAN_INVALID", userId);
    throw new Error("TICKET_NOT_FOUND");
  }
  if (!canCheckInTicket(actor, ticket, userId)) throw new Error("TICKET_FORBIDDEN");
  if (expectedEventId && ticket.eventId !== expectedEventId) throw new Error("TICKET_WRONG_EVENT");
  if (process.env.PHYSICAL_TICKETS_ENABLED === "true" && ticket.paymentStatus != null) {
    if (ticket.paymentStatus === "VOID" || ticket.voidedAt || ticket.physicalBatch?.voidedAt) {
      await recordPhysicalTicketScanAudit(ticket.shortCode, "SCAN_VOIDED", userId);
      throw new Error("TICKET_VOIDED");
    }
    if (ticket.checkIn) {
      await recordPhysicalTicketScanAudit(ticket.shortCode, "SCAN_ALREADY_USED", userId);
      return {
        alreadyUsed: true,
        checkedInAt: ticket.checkIn.checkedInAt,
        ticket: { ...ticket, status: "USED" },
      };
    }
    if (ticket.paymentStatus === "UNPAID" || ticket.paymentStatus === "PENDING") {
      await recordPhysicalTicketScanAudit(ticket.shortCode, "SCAN_UNPAID", userId);
      throw new Error("TICKET_UNPAID");
    }
  }
  if (ticket.status === "USED") throw new Error("TICKET_ALREADY_USED");
  if (ticket.status !== "ACTIVE") throw new Error("TICKET_NOT_ACTIVE");
  const checkIn = await consumeTicket(ticket, userId);
  return { checkIn, ticket: { ...ticket, status: "USED" } };
}

export async function getEventOperations(userId, eventId) {
  const [event, actor, tickets] = await findEventOperations(eventId, userId);
  if (!event) throw new Error("EVENT_NOT_FOUND");
  if (actor?.role !== "ADMIN" && event.store?.userId !== userId && !event.staff.length) throw new Error("TICKET_FORBIDDEN");
  return { event: { id: event.id, title: event.title, venue: event.venue, startsAt: event.startsAt }, canIssuePhysicalTickets: actor?.role === "ADMIN" || event.store?.userId === userId, ticketTiers: event.ticketTiers.map((tier) => ({ ...tier, price: Number(tier.price) })), counts: { issued: event._count.tickets, checkedIn: event._count.checkIns, remaining: Math.max(event._count.tickets - event._count.checkIns, 0) }, tickets };
}

export async function getPhysicalTicketMoneyReport(userId, eventId) {
  const [actor, result] = await Promise.all([findCheckInActor(userId), readPhysicalTicketMoneyReport(eventId)]);
  if (!result) throw new Error("EVENT_NOT_FOUND");
  if (actor?.role !== "ADMIN" && result.event.store?.userId !== userId) {
    throw new Error("ORGANIZER_PERMISSION_REQUIRED");
  }
  return { eventId: result.event.id, eventTitle: result.event.title, batches: result.report };
}

export async function preparePhysicalTicketBatch(userId, { eventId, tierId, quantity, requestId, label = null, sellerId = null, payFirst = false }) {
  const [event, actor] = await Promise.all([findEventForPhysicalIssuance(eventId), findCheckInActor(userId)]);
  if (!event) throw new Error("EVENT_NOT_FOUND");
  if (actor?.role !== "ADMIN" && event.store?.userId !== userId) throw new Error("TICKET_ISSUE_FORBIDDEN");
  if (payFirst && process.env.PHYSICAL_TICKETS_ENABLED !== "true") throw new Error("PHYSICAL_TICKETS_DISABLED");
  const existing = await findPhysicalTicketBatchByRequest(requestId);
  if (existing) {
    if (existing.createdById !== userId && actor?.role !== "ADMIN" && existing.event.store?.userId !== userId) throw new Error("TICKET_ISSUE_FORBIDDEN");
    const existingPayFirst = existing.tierPriceKes != null
      && existing.tickets.length > 0
      && existing.tickets.every((ticket) => Boolean(ticket.shortCode));
    if (existingPayFirst !== payFirst) {
      throw new Error("PHYSICAL_TICKET_BATCH_MODE_MISMATCH");
    }
    return existing;
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 2000) throw new Error("INVALID_PHYSICAL_TICKET_QUANTITY");
  if (!payFirst) {
    const codes = Array.from({ length: quantity }, () => randomUUID().replaceAll("-", "").toUpperCase());
    const tickets = await Promise.all(codes.map(async (ticketCode) => ({ ticketCode, qrCode: await createTicketQrCode(ticketCode) })));
    try {
      return await createPhysicalTicketBatch({ eventId, tierId, actorId: userId, requestId, quantity, tickets });
    } catch (error) {
      if (error.code === "P2002") {
        const raced = await findPhysicalTicketBatchByRequest(requestId);
        if (raced && (raced.createdById === userId || actor?.role === "ADMIN" || raced.event.store?.userId === userId)) {
          if (raced.tierPriceKes != null || raced.tickets.some((ticket) => ticket.shortCode)) {
            throw new Error("PHYSICAL_TICKET_BATCH_MODE_MISMATCH");
          }
          return raced;
        }
      }
      throw error;
    }
  }

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const ticketCodes = Array.from({ length: quantity }, () => randomUUID().replaceAll("-", "").toUpperCase());
    const shortCodes = createPhysicalTicketShortCodes(quantity);
    const tickets = await Promise.all(ticketCodes.map(async (ticketCode, index) => ({
      ticketCode,
      shortCode: shortCodes[index],
      qrCode: await createTicketQrCode(ticketCode),
    })));
    try {
      return await createPhysicalTicketBatch({
        eventId, tierId, actorId: userId, requestId, quantity, tickets, payFirst: true, label, sellerId,
      });
    } catch (error) {
      if (error.message !== "PHYSICAL_TICKET_CODE_COLLISION" && error.code !== "P2002") throw error;
      const raced = await findPhysicalTicketBatchByRequest(requestId);
      if (raced) {
        if (raced.createdById !== userId && actor?.role !== "ADMIN" && raced.event.store?.userId !== userId) throw new Error("TICKET_ISSUE_FORBIDDEN");
        if (raced.tierPriceKes == null || !raced.tickets.length || raced.tickets.some((ticket) => !ticket.shortCode)) throw new Error("PHYSICAL_TICKET_BATCH_MODE_MISMATCH");
        return raced;
      }
      if (attempt === 3) throw new Error("PHYSICAL_TICKET_CODE_COLLISION");
    }
  }
  throw new Error("PHYSICAL_TICKET_CODE_COLLISION");
}

export async function getPhysicalTicketBatchForIssue(userId, batchId, { payFirst = false } = {}) {
  const [batch, actor] = await Promise.all([findPhysicalTicketBatch(batchId), findCheckInActor(userId)]);
  if (!batch) throw new Error("TICKET_BATCH_NOT_FOUND");
  if (actor?.role !== "ADMIN" && batch.createdBy.id !== userId && batch.event.store?.userId !== userId) throw new Error("TICKET_ISSUE_FORBIDDEN");
  const isPayFirst = batch.tierPriceKes != null
    && batch.tickets.length > 0
    && batch.tickets.every((ticket) => Boolean(ticket.shortCode));
  if (isPayFirst !== payFirst) throw new Error("PHYSICAL_TICKET_BATCH_MODE_MISMATCH");
  return batch;
}

export async function finalizePhysicalTicketBatch(batchId) {
  await markPhysicalTicketBatchReady(batchId);
  return findPhysicalTicketBatch(batchId);
}

export function deleteOrganizerPhysicalTicket(userId, ticketId) {
  const normalizedTicketId = String(ticketId || "").trim();
  if (!normalizedTicketId || normalizedTicketId.length > 128) throw new Error("TICKET_NOT_FOUND");
  return deleteOrganizerPhysicalTicketRecord(normalizedTicketId, userId);
}

async function getPhysicalTicketOperationActor(userId) {
  if (process.env.PHYSICAL_TICKETS_ENABLED !== "true") throw new Error("PHYSICAL_TICKETS_DISABLED");
  const actor = await findCheckInActor(userId);
  if (!actor) throw new Error("TICKET_ISSUE_FORBIDDEN");
  return actor;
}

function normalizePhysicalTicketOperationId(value) {
  const id = String(value || "").trim();
  if (!id || id.length > 128) throw new Error("TICKET_NOT_FOUND");
  return id;
}

function normalizePhysicalTicketVoidReason(value) {
  const reason = String(value || "").trim();
  if (!reason || reason.length > 500) throw new Error("PHYSICAL_TICKET_VOID_REASON_REQUIRED");
  return reason;
}

export async function markPhysicalTicketCashPaid(userId, ticketId) {
  const normalizedTicketId = normalizePhysicalTicketOperationId(ticketId);
  const actor = await getPhysicalTicketOperationActor(userId);
  const result = await markPhysicalTicketCashPaidRecord(normalizedTicketId, userId, actor.role === "ADMIN");
  const ticket = await prisma.ticket.findUnique({
    where: { id: result.id },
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
  return result;
}

export async function recheckPhysicalTicketPayment(userId, ticketId) {
  if (process.env.PHYSICAL_TICKETS_ENABLED !== "true") throw new Error("PHYSICAL_TICKETS_DISABLED");
  const normalizedTicketId = normalizePhysicalTicketOperationId(ticketId);
  const [actor, ticket] = await Promise.all([
    findCheckInActor(userId),
    findPhysicalTicketForRecheck(normalizedTicketId, userId),
  ]);
  if (!ticket || !ticket.shortCode || ticket.paymentStatus == null || !ticket.physicalBatch?.tierPriceKes) {
    throw new Error("TICKET_NOT_FOUND");
  }
  if (!canCheckInTicket(actor, { event: ticket.event }, userId)) throw new Error("TICKET_FORBIDDEN");
  if (ticket.paymentStatus === "PAID") return { handled: true, settled: true, status: "SUCCESS" };
  if (ticket.paymentStatus !== "PENDING" || ticket.voidedAt || ticket.physicalBatch.voidedAt) {
    throw new Error("PHYSICAL_TICKET_NOT_PENDING");
  }
  const attempt = ticket.physicalPaymentAttempts[0];
  if (!attempt) throw new Error("TICKET_PAYMENT_ATTEMPT_NOT_FOUND");
  return verifyPhysicalTicketPaymentAttempt(attempt.id);
}

export async function voidPhysicalTicket(userId, ticketId, reason) {
  const actor = await getPhysicalTicketOperationActor(userId);
  return voidPhysicalTicketRecord(
    normalizePhysicalTicketOperationId(ticketId),
    userId,
    actor.role === "ADMIN",
    normalizePhysicalTicketVoidReason(reason),
  );
}

export async function voidPhysicalTicketBatch(userId, batchId, reason) {
  const actor = await getPhysicalTicketOperationActor(userId);
  return voidPhysicalTicketBatchRecord(
    normalizePhysicalTicketOperationId(batchId),
    userId,
    actor.role === "ADMIN",
    normalizePhysicalTicketVoidReason(reason),
  );
}

export function getOwnedTicket(userId, ticketCode) { return findOwnedTicket(userId, ticketCode); }
export async function getOrganizerTicket(userId, ticketCode) {
  const [ticket, actor] = await Promise.all([findOrganizerTicket(ticketCode, userId), findCheckInActor(userId)]);
  if (!ticket || !canCheckInTicket(actor, ticket, userId)) throw new Error("TICKET_FORBIDDEN");
  const paidOnline = ticket.order?.isPaid && !["CANCELLED", "EXPIRED", "REFUNDED", "DISPUTED", "REQUIRES_REVIEW"].includes(ticket.order?.status);
  const readyPhysical = ticket.physicalBatch?.status === "READY";
  if (!paidOnline && !readyPhysical) throw new Error("TICKET_NOT_DOWNLOADABLE");
  return ticket;
}
export async function getOrganizerTicketSheet(userId, eventId, tierId) {
  await getEventOperations(userId, eventId);
  return findEventTicketSheet(eventId, tierId);
}
export function listAdminTickets(options) { return readAdminTickets(options); }
export async function resendOwnedTicket(userId, ticketCode, origin) {
  const ticket = await findOwnedTicket(userId, ticketCode);
  if (!ticket) throw new Error("TICKET_NOT_FOUND");
  const email = ticket.attendeeEmail || ticket.user.email;
  const qrCode = await createTicketQrCode(ticketCode);
  const delivery = await sendTicketEmail({ to: email, attendeeName: ticket.attendeeName || ticket.user.name, eventTitle: ticket.event.title, ticketCode, ticketTier: ticket.tier.name, eventDate: new Date(ticket.event.startsAt).toLocaleString("en-KE"), venue: ticket.event.venue, qrCodeUrl: qrCode, receiptUrl: `${origin}/orders`, event: ticket.event });
  await markTicketResent(ticket, userId);
  return delivery;
}
export async function transferOwnedTicket(userId, ticketCode, emailValue, attendeeName, origin) {
  const ticket = await findOwnedTicket(userId, ticketCode);
  if (!ticket) throw new Error("TICKET_NOT_FOUND");
  if (ticket.status !== "ACTIVE" || new Date(ticket.event.startsAt) <= new Date()) throw new Error("TICKET_NOT_TRANSFERABLE");
  const email = String(emailValue || "").trim().toLowerCase();
  const recipient = await findTicketRecipient(email);
  if (!recipient) throw new Error("RECIPIENT_NOT_FOUND");
  const qrCode = await createTicketQrCode(ticketCode);
  await transferTicket(ticket, userId, recipient, attendeeName);
  await sendTicketEmail({ to: recipient.email, attendeeName: attendeeName || recipient.name, eventTitle: ticket.event.title, ticketCode, ticketTier: ticket.tier.name, eventDate: new Date(ticket.event.startsAt).toLocaleString("en-KE"), venue: ticket.event.venue, qrCodeUrl: qrCode, receiptUrl: `${origin}/access`, event: ticket.event });
}
