import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getOwnedTicket, resendOwnedTicket, transferOwnedTicket } from "@/modules/ticketing";
import logger from "@/lib/logger";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { privateTicketPdfKey, ticketPdfExists, signTicketDownload, storeTicketPdf } from "@/lib/ticketStorage";
import { buildTicketPdf } from "@/lib/ticketPdf.js";
import { createTicketQrCode } from "@/lib/ticketQr.js";

export const runtime = "nodejs";
const log = logger.child({ route: "/api/tickets/[ticketCode]" });

function calendar(ticket) {
  const stamp = (value) => new Date(value).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const clean = (value) => String(value || "").replace(/[\\,;]/g, " ").replace(/\n/g, "\\n");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NexaAfriqa//Events//EN", "BEGIN:VEVENT", `UID:${ticket.ticketCode}@nexaafriqa.com`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(ticket.event.startsAt)}`, `DTEND:${stamp(ticket.event.endsAt || new Date(new Date(ticket.event.startsAt).getTime() + 7200000))}`, `SUMMARY:${clean(ticket.event.title)}`, `LOCATION:${clean(ticket.event.venue)}`, `DESCRIPTION:${clean(ticket.event.venueInstructions || "Present your secure QR ticket at entry.")}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
}

export async function GET(request, context) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { ticketCode } = await context.params;
    const ticket = await getOwnedTicket(userId, ticketCode);
    if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
    const format = new URL(request.url).searchParams.get("format");
    if (format === "calendar") return new Response(calendar(ticket), { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="${ticket.ticketCode}.ics"` } });
    if (format !== "pdf") return NextResponse.json({ ticket });

    const rate = await checkRateLimit(`ticket-pdf:${userId}`, 20, 60 * 1000);
    if (!rate.allowed) return NextResponse.json({ error: "Too many ticket downloads" }, { status: 429 });

    const headers = { "Cache-Control": "private, no-store" };
    if (!ticket.order?.isPaid || !["ACTIVE", "USED"].includes(ticket.status)
      || ["CANCELLED", "EXPIRED", "REFUNDED", "DISPUTED", "REQUIRES_REVIEW"].includes(ticket.order.status)) {
      return NextResponse.json({ error: "Ticket is not available for download" }, { status: 403, headers });
    }
    const key = privateTicketPdfKey(ticket);
    if (!(await ticketPdfExists(key))) {
      // Repair missing PDFs even when the background worker is delayed or offline.
      const qr = await createTicketQrCode(ticket.ticketCode);
      const bytes = Buffer.from(await buildTicketPdf(ticket, qr));
      if (bytes.length > 8 * 1024 * 1024) throw new Error("Ticket PDF exceeds 8 MB");
      await storeTicketPdf(key, bytes);
    }
    const url = await signTicketDownload(key, ticket.ticketCode);
    if (request.headers.get("accept")?.includes("application/json")) {
      return NextResponse.json({ status: "ready", url }, { headers });
    }
    return new Response(null, { status: 302, headers: { ...headers, Location: url } });
  } catch (error) {
    log.error({ err: error }, "Ticket download failed");
    return NextResponse.json({ error: "Ticket downloads are temporarily unavailable. Please try again shortly." }, { status: 503, headers: { "Cache-Control": "private, no-store", "Retry-After": "10" } });
  }
}

export async function POST(request, context) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { ticketCode } = await context.params;
  const ticket = await getOwnedTicket(userId, ticketCode);
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  const body = await request.json();
  if (body.action === "resend") {
    const result = await resendOwnedTicket(userId, ticketCode, new URL(request.url).origin);
    return NextResponse.json({ success: true, delivery: result.provider });
  }
  if (body.action === "transfer") {
    try { await transferOwnedTicket(userId, ticketCode, body.email, body.name, new URL(request.url).origin); }
    catch (error) { if (error.message === "RECIPIENT_NOT_FOUND") return NextResponse.json({ error: "Recipient needs a NexaAfriqa account" }, { status: 404 }); if (error.message === "TICKET_NOT_TRANSFERABLE") return NextResponse.json({ error: "Only active tickets for future events can be transferred" }, { status: 400 }); throw error; }
    return NextResponse.json({ success: true });
  }
  return NextResponse.json({ error: "Unsupported ticket action" }, { status: 400 });
}
