import prisma from "@/lib/prisma";
import { resolveTicketDetails } from "@/lib/ticketDetails.js";
import { getPayFirstTierPrice } from "./physical-ticket-codes.js";

export async function readAdminTickets({ cursor, take = 50 } = {}) {
  const resolvedTake = Math.min(Math.max(take, 1), 100);
  const rows = await prisma.ticket.findMany({
    take: resolvedTake + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      ticketCode: true,
      attendeeName: true,
      attendeeEmail: true,
      price: true,
      status: true,
      createdAt: true,
      event: { select: { title: true, startsAt: true } },
      tier: { select: { name: true } },
      order: {
        select: {
          id: true,
          isPaid: true,
          status: true,
          guestCheckout: { select: { name: true, email: true, phone: true } },
        },
      },
    },
  });
  const hasMore = rows.length > resolvedTake;
  if (hasMore) rows.pop();
  return {
    tickets: rows.map((ticket) => ({ ...ticket, price: Number(ticket.price) })),
    nextCursor: hasMore ? rows[resolvedTake - 1].id : null,
    hasMore,
  };
}

export function findTicketForCheckIn(ticketCode, userId) {
  return prisma.ticket.findUnique({
    where: { ticketCode },
    include: {
      event: {
        select: {
          id: true, title: true, venue: true, startsAt: true,
          store: { select: { userId: true } },
          staff: { where: { userId, isActive: true }, select: { id: true } },
        },
      },
    },
  });
}

export function findOrganizerTicket(ticketCode, userId) {
  return prisma.ticket.findUnique({
    where: { ticketCode },
    include: {
      user: { select: { name: true, email: true } },
      tier: true,
      order: { select: { id: true, isPaid: true, status: true, mpesaReceipt: true, pesapalTrackingId: true, invoiceCode: true } },
      physicalBatch: { select: { status: true } },
      event: { include: { store: { select: { userId: true } }, staff: { where: { userId, isActive: true }, select: { id: true } } } },
    },
  });
}

export function findCheckInActor(userId) {
  return prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
}

export function findEventOperations(eventId, userId) {
  return Promise.all([
    prisma.event.findUnique({ where: { id: eventId }, include: { store: { select: { userId: true } }, ticketTiers: { where: { isActive: true }, select: { id: true, name: true, price: true, capacity: true, soldCount: true } }, staff: { where: { userId, isActive: true }, select: { role: true } }, _count: { select: { tickets: true, checkIns: true } } } }),
    findCheckInActor(userId),
    prisma.ticket.findMany({ where: { eventId }, orderBy: { createdAt: "asc" }, select: { ticketCode: true, attendeeName: true, attendeeEmail: true, status: true, seatLabel: true, tier: { select: { id: true, name: true } }, checkIn: { select: { checkedInAt: true, checkedInBy: true } } } }),
  ]);
}

export function findEventForPhysicalIssuance(eventId) {
  return prisma.event.findUnique({ where: { id: eventId }, select: { id: true, status: true, ticketingEnabled: true, store: { select: { userId: true } } } });
}

export async function findOwnedTicket(userId, ticketCode) {
  const ticket = await prisma.ticket.findFirst({ where: { ticketCode, userId }, include: { user: { select: { name: true, email: true } }, tier: true, order: { include: { orderItems: true } }, event: true } });
  return resolveTicketDetails(ticket, prisma);
}
export function findEventTicketSheet(eventId, tierId) {
  return prisma.ticket.findMany({
    where: {
      eventId, tierId,
      status: { in: ["ACTIVE", "USED"] },
      order: { isPaid: true, status: { notIn: ["CANCELLED", "EXPIRED", "REFUNDED", "DISPUTED", "REQUIRES_REVIEW"] } },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: 2001,
    include: { event: { select: { title: true, startsAt: true, venue: true } }, tier: { select: { name: true } } },
  });
}

export async function createPhysicalTicketBatch({ eventId, tierId, actorId, requestId, quantity, tickets, payFirst = false, label = null, sellerId = null }) {
  const existing = await prisma.ticketBatch.findUnique({ where: { requestId }, include: { event: { select: { title: true, startsAt: true, venue: true, store: { select: { userId: true } } } }, tier: { select: { name: true } }, tickets: { orderBy: { createdAt: "asc" } } } });
  if (existing) {
    if (payFirst && (existing.tierPriceKes == null || existing.tickets.some((ticket) => !ticket.shortCode))) {
      throw new Error("PHYSICAL_TICKET_BATCH_MODE_MISMATCH");
    }
    return existing;
  }
  return prisma.$transaction(async (tx) => {
    const [tier] = await tx.$queryRaw`SELECT "id", "eventId", "capacity", "soldCount", "price", "isActive", "saleStartsAt", "saleEndsAt" FROM "EventTicketTier" WHERE "id" = ${tierId} FOR UPDATE`;
    if (!tier || tier.eventId !== eventId) throw new Error("TICKET_TIER_NOT_FOUND");
    const [event] = await tx.$queryRaw`SELECT "id", "status", "ticketingEnabled", "storeId" FROM "Event" WHERE "id" = ${eventId}`;
    if (!event) throw new Error("EVENT_NOT_FOUND");
    if (event.status !== "PUBLISHED" || !event.ticketingEnabled) throw new Error("TICKETING_NOT_OPEN");
    if (!tier.isActive) throw new Error("TICKET_TIER_INACTIVE");
    const now = new Date();
    if (tier.saleStartsAt && now < tier.saleStartsAt) throw new Error("TICKET_SALE_NOT_STARTED");
    if (tier.saleEndsAt && now > tier.saleEndsAt) throw new Error("TICKET_SALE_ENDED");
    if (tier.capacity != null && tier.soldCount + quantity > tier.capacity) throw new Error("TICKET_CAPACITY_EXCEEDED");
    let batchNumber = null;
    let tierPriceKes = null;
    if (payFirst) {
      tierPriceKes = getPayFirstTierPrice(tier);
      const shortCodes = tickets.map((ticket) => ticket.shortCode);
      if (shortCodes.some((code) => typeof code !== "string" || !/^CGT-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(code)) || new Set(shortCodes).size !== shortCodes.length) {
        throw new Error("INVALID_PHYSICAL_TICKET_SHORT_CODE");
      }
      const collision = await tx.ticket.findFirst({
        where: { shortCode: { in: shortCodes } },
        select: { id: true },
      });
      if (collision) throw new Error("PHYSICAL_TICKET_CODE_COLLISION");
      const latestBatch = await tx.ticketBatch.aggregate({
        where: { eventId, tierId },
        _max: { batchNumber: true },
      });
      batchNumber = (latestBatch._max.batchNumber || 0) + 1;
    }
    await tx.eventTicketTier.update({ where: { id: tierId }, data: { soldCount: { increment: quantity } } });
    const batch = await tx.ticketBatch.create({
      data: {
        eventId, tierId, createdById: actorId, requestId, quantity,
        ...(payFirst ? { tierPriceKes, batchNumber, label, sellerId } : {}),
      },
      select: { id: true },
    });
    await tx.ticket.createMany({
      data: tickets.map((ticket) => ({
        ...ticket,
        eventId,
        tierId,
        physicalBatchId: batch.id,
        price: tier.price,
        status: "PENDING_ISSUANCE",
        ...(payFirst ? { paymentStatus: "UNPAID" } : {}),
      })),
    });
    await tx.eventAuditLog.create({ data: { eventId, actorId, action: "PHYSICAL_TICKET_BATCH_CREATED", details: { batchId: batch.id, tierId, quantity } } });
    if (payFirst) {
      await tx.physicalTicketAudit.create({
        data: {
          batchId: batch.id,
          actorId,
          type: "BATCH_CREATED",
          meta: { batchNumber, shortCode: tickets.map((ticket) => ticket.shortCode), tierId, quantity },
        },
      });
    }
    return tx.ticketBatch.findUnique({ where: { id: batch.id }, include: { event: { select: { title: true, startsAt: true, venue: true, store: { select: { userId: true } } } }, tier: { select: { name: true } }, tickets: { orderBy: { createdAt: "asc" } } } });
  }, { maxWait: 10000, timeout: 30000 });
}

export function findPhysicalTicketBatch(batchId) {
  return prisma.ticketBatch.findUnique({ where: { id: batchId }, include: { event: { select: { id: true, title: true, startsAt: true, venue: true, store: { select: { userId: true } } } }, tier: { select: { id: true, name: true } }, createdBy: { select: { id: true } }, tickets: { orderBy: { createdAt: "asc" } } } });
}

export function findPhysicalTicketBatchByRequest(requestId) {
  return prisma.ticketBatch.findUnique({ where: { requestId }, include: { event: { select: { id: true, title: true, startsAt: true, venue: true, store: { select: { userId: true } } } }, tier: { select: { id: true, name: true } }, createdBy: { select: { id: true } }, tickets: { orderBy: { createdAt: "asc" } } } });
}

export function markPhysicalTicketBatchReady(batchId) {
  return prisma.$transaction(async (tx) => {
    const batch = await tx.ticketBatch.findUnique({ where: { id: batchId }, select: { eventId: true, quantity: true } });
    if (!batch) throw new Error("TICKET_BATCH_NOT_FOUND");
    await tx.ticket.updateMany({ where: { physicalBatchId: batchId, status: "PENDING_ISSUANCE" }, data: { status: "ACTIVE" } });
    await tx.ticketBatch.update({ where: { id: batchId }, data: { status: "READY", readyAt: new Date() } });
    await tx.eventAuditLog.create({ data: { eventId: batch.eventId, action: "PHYSICAL_TICKET_BATCH_READY", details: { batchId, quantity: batch.quantity } } });
  });
}

export async function deleteOrganizerPhysicalTicketRecord(ticketId, userId) {
  return prisma.$transaction(async (tx) => {
    const [ticket] = await tx.$queryRaw`
      SELECT t."id", t."eventId", t."tierId", t."physicalBatchId", t."orderId", t."status", t."ticketCode"
      FROM "Ticket" t
      JOIN "Event" e ON e."id" = t."eventId"
      JOIN "Store" s ON s."id" = e."storeId"
      WHERE t."id" = ${ticketId} AND s."userId" = ${userId}
      FOR UPDATE OF t
    `;
    if (!ticket) throw new Error("TICKET_NOT_FOUND");
    if (!ticket.physicalBatchId || ticket.orderId) throw new Error("TICKET_NOT_PHYSICAL");
    if (!["ACTIVE", "PENDING_ISSUANCE"].includes(ticket.status)) throw new Error("TICKET_CANNOT_DELETE");
    const checkIn = await tx.eventCheckIn.findUnique({ where: { ticketId: ticket.id }, select: { id: true } });
    if (checkIn) throw new Error("TICKET_CANNOT_DELETE");
    if (ticket.tierId) {
      const [tier] = await tx.$queryRaw`SELECT "id", "soldCount" FROM "EventTicketTier" WHERE "id" = ${ticket.tierId} FOR UPDATE`;
      if (!tier || tier.soldCount < 1) throw new Error("TICKET_INVENTORY_INCONSISTENT");
      await tx.eventTicketTier.update({ where: { id: tier.id }, data: { soldCount: { decrement: 1 } } });
    }
    await tx.eventAuditLog.create({ data: { eventId: ticket.eventId, ticketId: ticket.id, actorId: userId, action: "PHYSICAL_TICKET_DELETED", details: { ticketCodeSuffix: ticket.ticketCode.slice(-6), tierId: ticket.tierId, batchId: ticket.physicalBatchId } } });
    await tx.ticket.delete({ where: { id: ticket.id } });
    return { id: ticket.id, ticketCode: ticket.ticketCode, eventId: ticket.eventId };
  }, { maxWait: 10000, timeout: 15000 });
}

export function findTicketRecipient(email) { return prisma.user.findUnique({ where: { email }, select: { id: true, name: true, email: true } }); }
export function markTicketResent(ticket, actorId) { return prisma.$transaction([prisma.ticket.update({ where: { id: ticket.id }, data: { resentAt: new Date() } }), prisma.eventAuditLog.create({ data: { eventId: ticket.eventId, ticketId: ticket.id, actorId, action: "TICKET_RESENT", details: { email: ticket.attendeeEmail || ticket.user.email } } })]); }
export function transferTicket(ticket, actorId, recipient, attendeeName) { return prisma.$transaction([prisma.ticket.update({ where: { id: ticket.id }, data: { userId: recipient.id, attendeeName: attendeeName || recipient.name, attendeeEmail: recipient.email, transferredFromUserId: actorId, transferredAt: new Date() } }), prisma.eventAuditLog.create({ data: { eventId: ticket.eventId, ticketId: ticket.id, actorId, action: "TICKET_TRANSFERRED", details: { recipientId: recipient.id } } })]); }

export function consumeTicket(ticket, checkedInBy) {
  return prisma.$transaction(async (tx) => {
    const consumed = await tx.ticket.updateMany({
      where: { id: ticket.id, status: "ACTIVE" },
      data: { status: "USED" },
    });
    if (consumed.count !== 1) throw new Error("TICKET_ALREADY_USED");
    const checkIn = await tx.eventCheckIn.create({ data: { eventId: ticket.eventId, ticketId: ticket.id, checkedInBy } });
    await tx.eventAuditLog.create({ data: { eventId: ticket.eventId, ticketId: ticket.id, actorId: checkedInBy, action: "TICKET_CHECKED_IN" } });
    return checkIn;
  });
}
