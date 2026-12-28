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
      ...(process.env.PHYSICAL_TICKETS_ENABLED === "true" ? {
        shortCode: true,
        paymentStatus: true,
        paymentMethod: true,
        paidAt: true,
        physicalBatch: { select: { tierPriceKes: true, batchNumber: true, label: true } },
      } : {}),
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
  const normalized = String(ticketCode || "").trim();
  const payFirstEnabled = process.env.PHYSICAL_TICKETS_ENABLED === "true";
  const where = payFirstEnabled
    ? {
        OR: [
          { ticketCode: normalized },
          { shortCode: { equals: normalized, mode: "insensitive" } },
        ],
      }
    : { ticketCode: normalized };
  return prisma.ticket.findFirst({
    where,
    include: {
      physicalBatch: { select: { id: true, batchNumber: true, voidedAt: true } },
      tier: { select: { id: true, name: true } },
      event: {
        select: {
          id: true, title: true, venue: true, startsAt: true,
          store: { select: { userId: true } },
          staff: { where: { userId, isActive: true }, select: { id: true } },
        },
      },
      checkIn: { select: { checkedInAt: true, checkedInBy: true } },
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
      event: { include: { store: { select: { userId: true, name: true, logo: true } }, staff: { where: { userId, isActive: true }, select: { id: true } } } },
    },
  });
}

export function findCheckInActor(userId) {
  return prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
}

export function findPhysicalTicketForRecheck(ticketId, userId) {
  return prisma.ticket.findUnique({
    where: { id: ticketId },
    select: {
      id: true,
      shortCode: true,
      paymentStatus: true,
      voidedAt: true,
      physicalBatchId: true,
      event: {
        select: {
          store: { select: { userId: true } },
          staff: { where: { userId, isActive: true }, select: { id: true } },
        },
      },
      physicalBatch: { select: { tierPriceKes: true, status: true, voidedAt: true } },
      physicalPaymentAttempts: {
        where: { status: { in: ["INITIATED", "QUEUED"] } },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { id: true, status: true },
      },
    },
  });
}

export async function readPhysicalTicketMoneyReport(eventId) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { id: true, title: true, store: { select: { userId: true } } },
  });
  if (!event) return null;

  const batches = await prisma.ticketBatch.findMany({
    where: { eventId, tierPriceKes: { not: null } },
    include: {
      tier: { select: { id: true, name: true } },
      tickets: {
        select: {
          id: true,
          status: true,
          paymentStatus: true,
          paymentMethod: true,
          checkIn: { select: { id: true } },
        },
      },
    },
    orderBy: [{ batchNumber: "asc" }, { createdAt: "asc" }],
  });

  const report = batches.map((batch) => {
    const tickets = batch.tickets;
    const paid = tickets.filter((ticket) => ticket.paymentStatus === "PAID");
    const mpesa = paid.filter((ticket) => ticket.paymentMethod === "MPESA");
    const cash = paid.filter((ticket) => ticket.paymentMethod === "CASH");
    const unpaid = tickets.filter((ticket) => ticket.paymentStatus === "UNPAID");
    const pending = tickets.filter((ticket) => ticket.paymentStatus === "PENDING");
    const voided = tickets.filter((ticket) => ticket.paymentStatus === "VOID");
    const used = tickets.filter((ticket) => ticket.checkIn);
    const price = Number(batch.tierPriceKes);
    return {
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      tierId: batch.tier.id,
      tierName: batch.tier.name,
      tierPriceKes: price,
      printed: tickets.length,
      unpaid: unpaid.length,
      pending: pending.length,
      paid: paid.length,
      mpesaCount: mpesa.length,
      cashCount: cash.length,
      used: used.length,
      voided: voided.length,
      mpesaTotalKes: mpesa.length * price,
      cashTotalKes: cash.length * price,
      paidTotalKes: paid.length * price,
    };
  });

  return { event, report };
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
  const ticket = await prisma.ticket.findFirst({ where: { ticketCode, userId }, include: { user: { select: { name: true, email: true } }, tier: true, order: { include: { orderItems: true } }, event: { include: { store: { select: { name: true, logo: true } } } } } });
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
    include: { event: { select: { title: true, organizerName: true, startsAt: true, venue: true, store: { select: { name: true, logo: true } } } }, tier: { select: { name: true } } },
  });
}

export async function createPhysicalTicketBatch({ eventId, tierId, actorId, requestId, quantity, tickets, payFirst = false, label = null, sellerId = null }) {
  const existing = await prisma.ticketBatch.findUnique({ where: { requestId }, include: { event: { select: { title: true, organizerName: true, startsAt: true, venue: true, store: { select: { userId: true, name: true, logo: true } } } }, tier: { select: { name: true } }, tickets: { orderBy: { createdAt: "asc" } } } });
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
          meta: {
            batchNumber,
            ticketCode: tickets.map((ticket) => ticket.ticketCode),
            shortCode: tickets.map((ticket) => ticket.shortCode),
            tierId,
            quantity,
          },
        },
      });
    }
    return tx.ticketBatch.findUnique({ where: { id: batch.id }, include: { event: { select: { title: true, organizerName: true, startsAt: true, venue: true, store: { select: { userId: true, name: true, logo: true } } } }, tier: { select: { name: true } }, tickets: { orderBy: { createdAt: "asc" } } } });
  }, { maxWait: 10000, timeout: 30000 });
}

export function findPhysicalTicketBatch(batchId) {
  return prisma.ticketBatch.findUnique({ where: { id: batchId }, include: { event: { select: { id: true, title: true, organizerName: true, startsAt: true, venue: true, store: { select: { userId: true, name: true, logo: true } } } }, tier: { select: { id: true, name: true } }, createdBy: { select: { id: true } }, tickets: { orderBy: { createdAt: "asc" } } } });
}

export function findPhysicalTicketBatchByRequest(requestId) {
  return prisma.ticketBatch.findUnique({ where: { requestId }, include: { event: { select: { id: true, title: true, organizerName: true, startsAt: true, venue: true, store: { select: { userId: true, name: true, logo: true } } } }, tier: { select: { id: true, name: true } }, createdBy: { select: { id: true } }, tickets: { orderBy: { createdAt: "asc" } } } });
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
    const [reference] = await tx.$queryRaw`
      SELECT "physicalBatchId" FROM "Ticket" WHERE "id" = ${ticketId}
    `;
    if (!reference) throw new Error("TICKET_NOT_FOUND");
    if (reference.physicalBatchId) {
      await tx.$queryRaw`
        SELECT "id" FROM "TicketBatch" WHERE "id" = ${reference.physicalBatchId} FOR UPDATE
      `;
    }
    const [ticket] = await tx.$queryRaw`
      SELECT t."id", t."eventId", t."tierId", t."physicalBatchId", t."orderId", t."status",
        t."ticketCode", t."shortCode", t."paymentStatus"
      FROM "Ticket" t
      JOIN "Event" e ON e."id" = t."eventId"
      JOIN "Store" s ON s."id" = e."storeId"
      WHERE t."id" = ${ticketId} AND s."userId" = ${userId}
      FOR UPDATE OF t
    `;
    if (!ticket) throw new Error("TICKET_NOT_FOUND");
    if (!ticket.physicalBatchId || ticket.orderId) throw new Error("TICKET_NOT_PHYSICAL");
    if (!["ACTIVE", "PENDING_ISSUANCE"].includes(ticket.status)) throw new Error("TICKET_CANNOT_DELETE");
    const attemptCount = await tx.physicalTicketPaymentAttempt.count({ where: { ticketId: ticket.id } });
    if (
      ticket.paymentStatus === "PENDING"
      || ticket.paymentStatus === "PAID"
      || attemptCount > 0
      || (ticket.paymentStatus != null && ticket.paymentStatus !== "UNPAID")
    ) {
      throw new Error("TICKET_CANNOT_DELETE");
    }
    const checkIn = await tx.eventCheckIn.findUnique({ where: { ticketId: ticket.id }, select: { id: true } });
    if (checkIn) throw new Error("TICKET_CANNOT_DELETE");
    const batch = await tx.ticketBatch.findUnique({
      where: { id: ticket.physicalBatchId },
      select: { batchNumber: true },
    });
    if (ticket.tierId) {
      const [tier] = await tx.$queryRaw`SELECT "id", "soldCount" FROM "EventTicketTier" WHERE "id" = ${ticket.tierId} FOR UPDATE`;
      if (!tier || tier.soldCount < 1) throw new Error("TICKET_INVENTORY_INCONSISTENT");
      await tx.eventTicketTier.update({ where: { id: tier.id }, data: { soldCount: { decrement: 1 } } });
    }
    await tx.eventAuditLog.create({
      data: {
        eventId: ticket.eventId,
        ticketId: ticket.id,
        actorId: userId,
        action: "PHYSICAL_TICKET_DELETED",
        details: {
          ticketCode: ticket.ticketCode,
          shortCode: ticket.shortCode,
          batchNumber: batch?.batchNumber ?? null,
          tierId: ticket.tierId,
          batchId: ticket.physicalBatchId,
        },
      },
    });
    if (ticket.paymentStatus === "UNPAID") {
      await tx.physicalTicketAudit.create({
        data: {
          ticketId: ticket.id,
          batchId: ticket.physicalBatchId,
          actorId: userId,
          type: "VOIDED",
          meta: {
            action: "UNPAID_TICKET_DELETED",
            ticketCode: ticket.ticketCode,
            shortCode: ticket.shortCode,
            batchNumber: batch?.batchNumber ?? null,
          },
        },
      });
    }
    await tx.ticket.delete({ where: { id: ticket.id } });
    return { id: ticket.id, ticketCode: ticket.ticketCode, eventId: ticket.eventId };
  }, { maxWait: 10000, timeout: 15000 });
}

async function lockPhysicalTicketForOperation(tx, ticketId) {
  const [reference] = await tx.$queryRaw`
    SELECT "physicalBatchId" FROM "Ticket" WHERE "id" = ${ticketId}
  `;
  if (!reference?.physicalBatchId) return null;
  await tx.$queryRaw`
    SELECT "id" FROM "TicketBatch" WHERE "id" = ${reference.physicalBatchId} FOR UPDATE
  `;
  const [ticket] = await tx.$queryRaw`
    SELECT t."id", t."eventId", t."tierId", t."physicalBatchId", t."ticketCode",
      t."shortCode", t."status", t."paymentStatus", t."voidedAt",
      b."batchNumber", b."tierPriceKes", b."voidedAt" AS "batchVoidedAt",
      s."userId" AS "ownerId"
    FROM "Ticket" t
    JOIN "TicketBatch" b ON b."id" = t."physicalBatchId"
    JOIN "Event" e ON e."id" = t."eventId"
    LEFT JOIN "Store" s ON s."id" = e."storeId"
    WHERE t."id" = ${ticketId}
    FOR UPDATE OF t
  `;
  return ticket || null;
}

function assertPayFirstTicketAccess(ticket, userId, isAdmin) {
  if (!ticket) throw new Error("TICKET_NOT_FOUND");
  if (ticket.tierPriceKes == null || !ticket.shortCode || ticket.paymentStatus == null) {
    throw new Error("PHYSICAL_TICKET_NOT_PAY_FIRST");
  }
  if (!isAdmin && ticket.ownerId !== userId) throw new Error("TICKET_ISSUE_FORBIDDEN");
}

async function writePhysicalTicketAudit(tx, ticket, userId, type, additions = {}) {
  await tx.physicalTicketAudit.create({
    data: {
      ticketId: ticket.id,
      batchId: ticket.physicalBatchId,
      actorId: userId,
      type,
      meta: {
        ticketCode: ticket.ticketCode,
        shortCode: ticket.shortCode,
        batchNumber: ticket.batchNumber,
        ...additions,
      },
    },
  });
}

export async function markPhysicalTicketCashPaidRecord(ticketId, userId, isAdmin) {
  return prisma.$transaction(async (tx) => {
    const ticket = await lockPhysicalTicketForOperation(tx, ticketId);
    assertPayFirstTicketAccess(ticket, userId, isAdmin);
    if (ticket.status !== "ACTIVE" || ticket.batchVoidedAt || ticket.voidedAt) {
      throw new Error("PHYSICAL_TICKET_NOT_AVAILABLE");
    }
    if (ticket.paymentStatus !== "UNPAID") throw new Error("PHYSICAL_TICKET_NOT_UNPAID");
    const attemptCount = await tx.physicalTicketPaymentAttempt.count({ where: { ticketId } });
    if (attemptCount > 0) throw new Error("PHYSICAL_TICKET_ATTEMPT_EXISTS");

    const paidAt = new Date();
    const updated = await tx.ticket.updateMany({
      where: { id: ticketId, paymentStatus: "UNPAID", voidedAt: null },
      data: { paymentStatus: "PAID", paymentMethod: "CASH", paidAt, markedPaidBy: userId },
    });
    if (updated.count !== 1) throw new Error("PHYSICAL_TICKET_STATE_CHANGED");
    await writePhysicalTicketAudit(tx, ticket, userId, "PAID_CASH", { paidAt: paidAt.toISOString() });
    await tx.eventAuditLog.create({
      data: {
        eventId: ticket.eventId,
        ticketId: ticket.id,
        actorId: userId,
        action: "PHYSICAL_TICKET_CASH_PAID",
        details: { ticketCode: ticket.ticketCode, shortCode: ticket.shortCode, batchNumber: ticket.batchNumber },
      },
    });
    return { id: ticket.id, ticketCode: ticket.ticketCode, shortCode: ticket.shortCode };
  }, { maxWait: 10000, timeout: 15000 });
}

export async function voidPhysicalTicketRecord(ticketId, userId, isAdmin, reason) {
  return prisma.$transaction(async (tx) => {
    const ticket = await lockPhysicalTicketForOperation(tx, ticketId);
    assertPayFirstTicketAccess(ticket, userId, isAdmin);
    if (ticket.paymentStatus === "VOID" || ticket.batchVoidedAt || ticket.voidedAt) {
      return { id: ticket.id, shortCode: ticket.shortCode, alreadyVoided: true };
    }
    if (ticket.status !== "ACTIVE") throw new Error("TICKET_CANNOT_VOID");

    const now = new Date();
    const updated = await tx.ticket.updateMany({
      where: { id: ticketId, paymentStatus: ticket.paymentStatus, voidedAt: null },
      data: { paymentStatus: "VOID", voidedAt: now },
    });
    if (updated.count !== 1) throw new Error("PHYSICAL_TICKET_STATE_CHANGED");
    await tx.physicalTicketPaymentAttempt.updateMany({
      where: { ticketId, status: { in: ["INITIATED", "QUEUED"] } },
      data: { status: "CANCELLED", completedAt: now, resultDesc: "Ticket voided by organizer." },
    });
    await writePhysicalTicketAudit(tx, ticket, userId, "VOIDED", {
      action: "TICKET_VOIDED",
      reason,
      voidedAt: now.toISOString(),
    });
    await tx.eventAuditLog.create({
      data: {
        eventId: ticket.eventId,
        ticketId: ticket.id,
        actorId: userId,
        action: "PHYSICAL_TICKET_VOIDED",
        details: { ticketCode: ticket.ticketCode, shortCode: ticket.shortCode, batchNumber: ticket.batchNumber, reason },
      },
    });
    return { id: ticket.id, shortCode: ticket.shortCode, alreadyVoided: false };
  }, { maxWait: 10000, timeout: 15000 });
}

export async function voidPhysicalTicketBatchRecord(batchId, userId, isAdmin, reason) {
  return prisma.$transaction(async (tx) => {
    const [batch] = await tx.$queryRaw`
      SELECT b."id", b."eventId", b."batchNumber", b."tierPriceKes", b."voidedAt",
        s."userId" AS "ownerId"
      FROM "TicketBatch" b
      JOIN "Event" e ON e."id" = b."eventId"
      LEFT JOIN "Store" s ON s."id" = e."storeId"
      WHERE b."id" = ${batchId}
      FOR UPDATE OF b
    `;
    if (!batch) throw new Error("TICKET_BATCH_NOT_FOUND");
    if (batch.tierPriceKes == null) throw new Error("PHYSICAL_TICKET_NOT_PAY_FIRST");
    if (!isAdmin && batch.ownerId !== userId) throw new Error("TICKET_ISSUE_FORBIDDEN");
    if (batch.voidedAt) return { id: batch.id, voidedCount: 0, alreadyVoided: true };

    const tickets = await tx.ticket.findMany({
      where: { physicalBatchId: batchId },
      select: { id: true, ticketCode: true, shortCode: true, paymentStatus: true, status: true, voidedAt: true },
    });
    if (tickets.some((ticket) => !ticket.shortCode || ticket.paymentStatus == null)) {
      throw new Error("PHYSICAL_TICKET_BATCH_MODE_MISMATCH");
    }
    if (tickets.some((ticket) => ticket.status !== "ACTIVE")) throw new Error("TICKET_CANNOT_VOID");

    const now = new Date();
    const ticketsToVoid = tickets.filter((ticket) => ticket.paymentStatus !== "VOID" && !ticket.voidedAt);
    const ticketIds = ticketsToVoid.map((ticket) => ticket.id);
    const updatedTickets = await tx.ticket.updateMany({
      where: { physicalBatchId: batchId, paymentStatus: { in: ["UNPAID", "PENDING", "PAID"] }, voidedAt: null },
      data: { paymentStatus: "VOID", voidedAt: now },
    });
    if (updatedTickets.count !== ticketsToVoid.length) throw new Error("PHYSICAL_TICKET_STATE_CHANGED");
    await tx.ticketBatch.update({
      where: { id: batchId },
      data: { voidedAt: now, voidReason: reason },
    });
    if (ticketIds.length) {
      await tx.physicalTicketPaymentAttempt.updateMany({
        where: { ticketId: { in: ticketIds }, status: { in: ["INITIATED", "QUEUED"] } },
        data: { status: "CANCELLED", completedAt: now, resultDesc: "Ticket batch voided by organizer." },
      });
      await tx.physicalTicketAudit.createMany({
        data: ticketsToVoid.map((ticket) => ({
          ticketId: ticket.id,
          batchId,
          actorId: userId,
          type: "VOIDED",
          meta: {
            action: "BATCH_VOIDED",
            ticketCode: ticket.ticketCode,
            shortCode: ticket.shortCode,
            batchNumber: batch.batchNumber,
            reason,
            voidedAt: now.toISOString(),
          },
        })),
      });
    }
    await tx.eventAuditLog.create({
      data: {
        eventId: batch.eventId,
        actorId: userId,
        action: "PHYSICAL_TICKET_BATCH_VOIDED",
        details: { batchId, batchNumber: batch.batchNumber, quantity: ticketsToVoid.length, reason },
      },
    });
    return { id: batch.id, voidedCount: ticketsToVoid.length, alreadyVoided: false };
  }, { maxWait: 10000, timeout: 30000 });
}

export function findTicketRecipient(email) { return prisma.user.findUnique({ where: { email }, select: { id: true, name: true, email: true } }); }
export function markTicketResent(ticket, actorId) { return prisma.$transaction([prisma.ticket.update({ where: { id: ticket.id }, data: { resentAt: new Date() } }), prisma.eventAuditLog.create({ data: { eventId: ticket.eventId, ticketId: ticket.id, actorId, action: "TICKET_RESENT", details: { email: ticket.attendeeEmail || ticket.user.email } } })]); }
export function transferTicket(ticket, actorId, recipient, attendeeName) { return prisma.$transaction([prisma.ticket.update({ where: { id: ticket.id }, data: { userId: recipient.id, attendeeName: attendeeName || recipient.name, attendeeEmail: recipient.email, transferredFromUserId: actorId, transferredAt: new Date() } }), prisma.eventAuditLog.create({ data: { eventId: ticket.eventId, ticketId: ticket.id, actorId, action: "TICKET_TRANSFERRED", details: { recipientId: recipient.id } } })]); }

export function consumeTicket(ticket, checkedInBy) {
  return prisma.$transaction(async (tx) => {
    if (ticket.paymentStatus != null) {
      if (ticket.paymentStatus === "PAID" && ticket.status === "ACTIVE" && !ticket.voidedAt && !ticket.physicalBatch?.voidedAt) {
        const consumed = await tx.ticket.updateMany({
          where: {
            id: ticket.id,
            status: "ACTIVE",
            paymentStatus: "PAID",
            voidedAt: null,
          },
          data: { status: "USED" },
        });
        if (consumed.count !== 1) throw new Error("TICKET_ALREADY_USED");
        const checkIn = await tx.eventCheckIn.create({
          data: { eventId: ticket.eventId, ticketId: ticket.id, checkedInBy },
        });
        await tx.eventAuditLog.create({
          data: {
            eventId: ticket.eventId,
            ticketId: ticket.id,
            actorId: checkedInBy,
            action: "TICKET_CHECKED_IN",
            details: { shortCode: ticket.shortCode, batchNumber: ticket.physicalBatch?.batchNumber ?? null },
          },
        });
        await tx.physicalTicketAudit.create({
          data: {
            ticketId: ticket.id,
            batchId: ticket.physicalBatchId,
            actorId: checkedInBy,
            type: "SCAN_ADMITTED",
            meta: {
              ticketCode: ticket.ticketCode,
              shortCode: ticket.shortCode,
              batchNumber: ticket.physicalBatch?.batchNumber ?? null,
            },
          },
        });
        return checkIn;
      }

      if (ticket.paymentStatus === "VOID" || ticket.voidedAt || ticket.physicalBatch?.voidedAt) {
        throw new Error("TICKET_VOIDED");
      }
      if (ticket.paymentStatus === "UNPAID" || ticket.paymentStatus === "PENDING") {
        throw new Error("TICKET_UNPAID");
      }
    }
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

export async function recordPhysicalTicketScanAudit(shortCode, type, actorId) {
  if (process.env.PHYSICAL_TICKETS_ENABLED !== "true") return null;
  return prisma.physicalTicketAudit.create({
    data: {
      ticketId: null,
      batchId: null,
      actorId,
      type,
      meta: { shortCode: String(shortCode || "").trim().toUpperCase() },
    },
  });
}
