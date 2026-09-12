import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { buildTicketPdf } from "@/lib/ticketPdf";
import { getOwnedTicket, resendOwnedTicket, transferOwnedTicket } from "@/modules/ticketing";
import { createTicketQrCode } from "@/lib/ticketQr";
import logger from "@/lib/logger";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { downloadPdfFromR2, ticketPdfKey, uploadPdfToR2 } from "@/lib/r2";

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

    const maxBytes = 8 * 1024 * 1024;
    let bytes;
    try {
      bytes = (await downloadPdfFromR2(ticketPdfKey(ticket.id))).body;
    } catch {
      const qrCode = await createTicketQrCode(ticket.ticketCode);
      bytes = Buffer.from(await buildTicketPdf(ticket, qrCode));
      if (bytes.length <= maxBytes) await uploadPdfToR2(bytes, ticketPdfKey(ticket.id)).catch(() => {});
    }
    if (bytes.length > maxBytes) return NextResponse.json({ error: "Generated ticket is too large" }, { status: 413 });
    return new Response(Buffer.from(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="NexaAfriqa-${ticket.ticketCode}.pdf"`, "Cache-Control": "private, no-store" } });
  } catch (error) {
    log.error({ err: error }, "Ticket download failed");
    return NextResponse.json({ error: "Unable to generate ticket download" }, { status: 500 });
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
