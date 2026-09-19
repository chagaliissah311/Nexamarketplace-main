import { inngest } from "./client";
import prisma from "../lib/prisma";
import { buildTicketPdf } from "../lib/ticketPdf.js";
import { createTicketQrCode } from "../lib/ticketQr.js";
import { resolveTicketDetails } from "../lib/ticketDetails.js";
import { privateTicketPdfKey, ticketPdfExists, storeTicketPdf } from "../lib/ticketStorage.js";

export const generateTicketPdf = inngest.createFunction({
  id: "generate-ticket-pdf",
  retries: 5,
  concurrency: [{ limit: 4 }, { limit: 1, key: "event.data.ticketId" }],
  triggers: [{ event: "ticket/pdf.requested" }],
}, async ({ event, step }) => step.run("generate-and-store", async () => {
  const ticketId = event.data?.ticketId;
  if (!ticketId) return { skipped: true };
  let ticket = await prisma.ticket.findUnique({
    where: { id: ticketId }, include: { event: true, tier: true, user: true, order: { include: { orderItems: true } } },
  });
  if (!ticket || !ticket.order?.isPaid || !["ACTIVE", "USED"].includes(ticket.status)
    || ["CANCELLED", "EXPIRED", "REFUNDED", "DISPUTED", "REQUIRES_REVIEW"].includes(ticket.order.status)) {
    return { skipped: true };
  }
  ticket = await resolveTicketDetails(ticket, prisma);
  const key = privateTicketPdfKey(ticket);
  // Keep existence check, generation and upload in one serialized step.
  if (await ticketPdfExists(key)) return { ready: true };
  const qr = await createTicketQrCode(ticket.ticketCode);
  const bytes = Buffer.from(await buildTicketPdf(ticket, qr));
  if (bytes.length > 8 * 1024 * 1024) throw new Error("Ticket PDF exceeds 8 MB");
  await storeTicketPdf(key, bytes);
  return { ready: true };
}));
