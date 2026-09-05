import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { getOwnedTicket, resendOwnedTicket, transferOwnedTicket } from "@/modules/ticketing";
import { createTicketQrCode } from "@/lib/ticketQr";
import logger from "@/lib/logger";

export const runtime = "nodejs";
const log = logger.child({ route: "/api/tickets/[ticketCode]" });

function pdfText(value, fallback = "") {
  return String(value ?? fallback)
    .normalize("NFKD")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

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

    const pdf = await PDFDocument.create();
    const page = pdf.addPage([420, 650]);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const regular = await pdf.embedFont(StandardFonts.Helvetica);
    page.drawRectangle({ x: 0, y: 550, width: 420, height: 100, color: rgb(0.06, 0.09, 0.16) });
    page.drawText("NexaAfriqa Event Ticket", { x: 28, y: 600, size: 22, font: bold, color: rgb(1, 1, 1) });
    const startsAt = ticket.event?.startsAt ? new Date(ticket.event.startsAt) : null;
    const date = startsAt && !Number.isNaN(startsAt.getTime()) ? startsAt.toLocaleString("en-KE") : "Date to be confirmed";
    const receipt = ticket.order?.mpesaReceipt || ticket.order?.pesapalTrackingId || ticket.order?.invoiceCode || ticket.order?.id || "Paid";
    const rows = [["Event", ticket.event?.title || "Event ticket"], ["Ticket", ticket.ticketCode], ["Tier", ticket.tier?.name || "General Admission"], ["Attendee", ticket.attendeeName || ticket.user?.name || "Guest"], ["Date", date], ["Venue", ticket.event?.venue || "To be confirmed"], ["Receipt", receipt]];
    let y = 515;
    for (const [label, value] of rows) { page.drawText(label.toUpperCase(), { x: 28, y, size: 8, font: bold, color: rgb(.4, .45, .55) }); page.drawText(pdfText(value).slice(0, 58), { x: 28, y: y - 18, size: 12, font: regular, color: rgb(.08, .1, .16) }); y -= 58; }
    const qrCode = await createTicketQrCode(ticket.ticketCode);
    if (qrCode.startsWith("data:image/png;base64,")) {
      try { const image = await pdf.embedPng(Buffer.from(qrCode.split(",")[1], "base64")); page.drawImage(image, { x: 270, y: 35, width: 115, height: 115 }); }
      catch (error) { log.warn({ err: error, ticketCode }, "Ticket QR could not be embedded in PDF"); }
    }
    page.drawText(pdfText(ticket.event?.venueInstructions, "Present this ticket and QR code at the entrance. QR codes permit one check-in only."), { x: 28, y: 45, size: 9, font: regular, maxWidth: 225, lineHeight: 13, color: rgb(.3, .35, .42) });
    const bytes = await pdf.save();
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
