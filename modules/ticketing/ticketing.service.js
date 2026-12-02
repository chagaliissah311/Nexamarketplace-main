import { consumeTicket, findCheckInActor, findEventOperations, findEventTicketSheet, findOrganizerTicket, findOwnedTicket, findTicketForCheckIn, findTicketRecipient, markTicketResent, readAdminTickets, transferTicket } from "./ticketing.repository.js";
import { sendTicketEmail } from "@/lib/ticketEmail";
import { createTicketQrCode } from "@/lib/ticketQr";

export function canCheckInTicket(actor, ticket, userId) {
  return actor?.role === "ADMIN" || ticket?.event?.store?.userId === userId || Boolean(ticket?.event?.staff?.length);
}

export async function checkInTicket(userId, ticketCode, expectedEventId) {
  const normalizedCode = String(ticketCode || "").trim();
  if (!normalizedCode) throw new Error("TICKET_CODE_REQUIRED");
  const [ticket, actor] = await Promise.all([
    findTicketForCheckIn(normalizedCode, userId),
    findCheckInActor(userId),
  ]);
  if (!ticket) throw new Error("TICKET_NOT_FOUND");
  if (!canCheckInTicket(actor, ticket, userId)) throw new Error("TICKET_FORBIDDEN");
  if (expectedEventId && ticket.eventId !== expectedEventId) throw new Error("TICKET_WRONG_EVENT");
  const checkIn = await consumeTicket(ticket, userId);
  return { checkIn, ticket: { ...ticket, status: "USED" } };
}

export async function getEventOperations(userId, eventId) {
  const [event, actor, tickets] = await findEventOperations(eventId, userId);
  if (!event) throw new Error("EVENT_NOT_FOUND");
  if (actor?.role !== "ADMIN" && event.store?.userId !== userId && !event.staff.length) throw new Error("TICKET_FORBIDDEN");
  return { event: { id: event.id, title: event.title, venue: event.venue, startsAt: event.startsAt }, counts: { issued: event._count.tickets, checkedIn: event._count.checkIns, remaining: Math.max(event._count.tickets - event._count.checkIns, 0) }, tickets };
}

export function getOwnedTicket(userId, ticketCode) { return findOwnedTicket(userId, ticketCode); }
export async function getOrganizerTicket(userId, ticketCode) {
  const [ticket, actor] = await Promise.all([findOrganizerTicket(ticketCode, userId), findCheckInActor(userId)]);
  if (!ticket || !canCheckInTicket(actor, ticket, userId)) throw new Error("TICKET_FORBIDDEN");
  if (!ticket.order?.isPaid || ["CANCELLED", "EXPIRED", "REFUNDED", "DISPUTED", "REQUIRES_REVIEW"].includes(ticket.order?.status)) throw new Error("TICKET_NOT_DOWNLOADABLE");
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
  const delivery = await sendTicketEmail({ to: email, attendeeName: ticket.attendeeName || ticket.user.name, eventTitle: ticket.event.title, ticketCode, ticketTier: ticket.tier.name, eventDate: new Date(ticket.event.startsAt).toLocaleString("en-KE"), venue: ticket.event.venue, qrCodeUrl: qrCode, receiptUrl: `${origin}/orders` });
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
  await sendTicketEmail({ to: recipient.email, attendeeName: attendeeName || recipient.name, eventTitle: ticket.event.title, ticketCode, ticketTier: ticket.tier.name, eventDate: new Date(ticket.event.startsAt).toLocaleString("en-KE"), venue: ticket.event.venue, qrCodeUrl: qrCode, receiptUrl: `${origin}/access` });
}
