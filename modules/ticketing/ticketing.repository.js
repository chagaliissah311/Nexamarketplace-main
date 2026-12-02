import prisma from "@/lib/prisma";
import { resolveTicketDetails } from "@/lib/ticketDetails.js";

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
      event: { include: { store: { select: { userId: true } }, staff: { where: { userId, isActive: true }, select: { id: true } } } },
    },
  });
}

export function findCheckInActor(userId) {
  return prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
}

export function findEventOperations(eventId, userId) {
  return Promise.all([
    prisma.event.findUnique({ where: { id: eventId }, include: { store: { select: { userId: true } }, staff: { where: { userId, isActive: true }, select: { role: true } }, _count: { select: { tickets: true, checkIns: true } } } }),
    findCheckInActor(userId),
    prisma.ticket.findMany({ where: { eventId }, orderBy: { createdAt: "asc" }, select: { ticketCode: true, attendeeName: true, attendeeEmail: true, status: true, seatLabel: true, tier: { select: { id: true, name: true } }, checkIn: { select: { checkedInAt: true, checkedInBy: true } } } }),
  ]);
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
export function findTicketRecipient(email) { return prisma.user.findUnique({ where: { email }, select: { id: true, name: true, email: true } }); }
export function markTicketResent(ticket, actorId) { return prisma.$transaction([prisma.ticket.update({ where: { id: ticket.id }, data: { resentAt: new Date() } }), prisma.eventAuditLog.create({ data: { eventId: ticket.eventId, ticketId: ticket.id, actorId, action: "TICKET_RESENT", details: { email: ticket.attendeeEmail || ticket.user.email } } })]); }
export function transferTicket(ticket, actorId, recipient, attendeeName) { return prisma.$transaction([prisma.ticket.update({ where: { id: ticket.id }, data: { userId: recipient.id, attendeeName: attendeeName || recipient.name, attendeeEmail: recipient.email, transferredFromUserId: actorId, transferredAt: new Date() } }), prisma.eventAuditLog.create({ data: { eventId: ticket.eventId, ticketId: ticket.id, actorId, action: "TICKET_TRANSFERRED", details: { recipientId: recipient.id } } })]); }

export function consumeTicket(ticket, checkedInBy) {
  return prisma.$transaction(async (tx) => {
    const consumed = await tx.ticket.updateMany({
      where: { id: ticket.id, status: { not: "USED" } },
      data: { status: "USED" },
    });
    if (consumed.count !== 1) throw new Error("TICKET_ALREADY_USED");
    const checkIn = await tx.eventCheckIn.create({ data: { eventId: ticket.eventId, ticketId: ticket.id, checkedInBy } });
    await tx.eventAuditLog.create({ data: { eventId: ticket.eventId, ticketId: ticket.id, actorId: checkedInBy, action: "TICKET_CHECKED_IN" } });
    return checkIn;
  });
}
