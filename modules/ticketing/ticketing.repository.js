import prisma from "@/lib/prisma";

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

export function findCheckInActor(userId) {
  return prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
}

export function consumeTicket(ticket, checkedInBy) {
  return prisma.$transaction(async (tx) => {
    const consumed = await tx.ticket.updateMany({
      where: { id: ticket.id, status: { not: "USED" } },
      data: { status: "USED", checkedInAt: new Date(), checkedInBy },
    });
    if (consumed.count !== 1) throw new Error("TICKET_ALREADY_USED");
    return tx.eventCheckIn.create({ data: { eventId: ticket.eventId, ticketId: ticket.id, checkedInBy } });
  });
}
