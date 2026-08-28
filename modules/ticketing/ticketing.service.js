import { consumeTicket, findCheckInActor, findTicketForCheckIn } from "./ticketing.repository.js";

export function canCheckInTicket(actor, ticket, userId) {
  return actor?.role === "ADMIN" || ticket?.event?.store?.userId === userId || Boolean(ticket?.event?.staff?.length);
}

export async function checkInTicket(userId, ticketCode) {
  const normalizedCode = String(ticketCode || "").trim();
  if (!normalizedCode) throw new Error("TICKET_CODE_REQUIRED");
  const [ticket, actor] = await Promise.all([
    findTicketForCheckIn(normalizedCode, userId),
    findCheckInActor(userId),
  ]);
  if (!ticket) throw new Error("TICKET_NOT_FOUND");
  if (!canCheckInTicket(actor, ticket, userId)) throw new Error("TICKET_FORBIDDEN");
  const checkIn = await consumeTicket(ticket, userId);
  return { checkIn, ticket: { ...ticket, status: "USED" } };
}
