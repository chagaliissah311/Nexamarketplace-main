import { auth } from "@clerk/nextjs/server";
import { finalizePhysicalTicketBatch, getOrganizerTicketSheet, getPhysicalTicketBatchForIssue, preparePhysicalTicketBatch } from "@/modules/ticketing";
import { buildTicketSheetPdf } from "@/lib/ticketPdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const eventId = params.get("eventId")?.trim();
  const tierId = params.get("tierId")?.trim();
  if (!eventId || !tierId || eventId.length > 128 || tierId.length > 128) {
    return Response.json({ error: "Choose an event and ticket type." }, { status: 400 });
  }
  try {
    const tickets = await getOrganizerTicketSheet(userId, eventId, tierId);
    if (!tickets.length) return Response.json({ error: "No paid tickets of this type are available." }, { status: 404 });
    if (tickets.length > 2000) return Response.json({ error: "This PDF exceeds the 2,000 ticket limit. Download smaller ticket groups by type." }, { status: 413 });
    const bytes = await buildTicketSheetPdf(tickets);
    const eventName = tickets[0].event?.title || "event";
    const tierName = tickets[0].tier?.name || "tickets";
    const safe = (value) => String(value).normalize("NFKD").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(0, 60) || "tickets";
    return new Response(bytes, { headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${safe(eventName)}-${safe(tierName)}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    } });
  } catch (error) {
    if (error.message === "TICKET_FORBIDDEN") return Response.json({ error: "Organizer or event staff permission required." }, { status: 403, headers: { "Cache-Control": "private, no-store" } });
    if (error.message === "EVENT_NOT_FOUND") return Response.json({ error: "Event not found." }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
    return Response.json({ error: "Ticket PDF is temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}

function pdfResponse(bytes, batch) {
  const safe = (value) => String(value).normalize("NFKD").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(0, 60) || "tickets";
  return new Response(bytes, { headers: {
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="${safe(batch.event.title)}-${safe(batch.tier.name)}-physical-tickets.pdf"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Ticket-Batch-Id": batch.id,
  } });
}

export async function POST(request) {
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  let body;
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid request." }, { status: 400 }); }
  const quantity = Number(body?.quantity);
  const payFirstEnabled = process.env.PHYSICAL_TICKETS_ENABLED === "true";
  try {
    let batch;
    if (typeof body?.batchId === "string" && body.batchId.length <= 128) {
      batch = await getPhysicalTicketBatchForIssue(userId, body.batchId);
    } else {
      const eventId = String(body?.eventId || "").trim();
      const tierId = String(body?.tierId || "").trim();
      const requestId = String(body?.requestId || "").trim();
      const label = typeof body?.label === "string" ? body.label.trim() : "";
      const sellerId = typeof body?.sellerId === "string" ? body.sellerId.trim() : "";
      if (!eventId || !tierId || eventId.length > 128 || tierId.length > 128 || !/^[a-zA-Z0-9_-]{16,100}$/.test(requestId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 2000 || (payFirstEnabled && (label.length > 100 || sellerId.length > 128))) {
        return Response.json({ error: "Choose a ticket type and a quantity from 1 to 2,000." }, { status: 400 });
      }
      batch = await preparePhysicalTicketBatch(userId, {
        eventId, tierId, quantity, requestId,
        ...(label ? { label } : {}),
        ...(sellerId ? { sellerId } : {}),
      });
    }
    const isPayFirstBatch = batch.tierPriceKes != null && batch.tickets.length > 0 && batch.tickets.every((ticket) => ticket.shortCode);
    if (isPayFirstBatch && !payFirstEnabled) {
      return Response.json({ error: "This ticket batch is currently unavailable." }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
    }
    if (payFirstEnabled && isPayFirstBatch) {
      if (batch.tickets.length > 2000) return Response.json({ error: "This batch exceeds the 2,000 ticket limit." }, { status: 413 });
      if (batch.status !== "READY") batch = await finalizePhysicalTicketBatch(batch.id);
      const batchQuantity = batch.quantity;
      const warnings = [];
      if (batchQuantity % 10 !== 0) warnings.push("For easier printing, choose a quantity in multiples of 10.");
      if (batchQuantity > 500) warnings.push("This batch will need to be split into smaller PDF files when downloaded.");
      return Response.json({
        batchId: batch.id,
        batchNumber: batch.batchNumber,
        quantity: batchQuantity,
        warnings,
      }, { headers: { "Cache-Control": "private, no-store" } });
    }
    if (batch.tickets.length > 2000) return Response.json({ error: "This PDF exceeds the 2,000 ticket limit." }, { status: 413 });
    const tickets = batch.tickets.map((ticket) => ({ ...ticket, event: batch.event, tier: batch.tier }));
    const bytes = await buildTicketSheetPdf(tickets);
    if (batch.status !== "READY") batch = await finalizePhysicalTicketBatch(batch.id);
    return pdfResponse(bytes, batch);
  } catch (error) {
    if (error.message === "TICKET_ISSUE_FORBIDDEN") return Response.json({ error: "Organizer permission required to issue physical tickets." }, { status: 403, headers: { "Cache-Control": "private, no-store" } });
    if (["EVENT_NOT_FOUND", "TICKET_BATCH_NOT_FOUND", "TICKET_TIER_NOT_FOUND"].includes(error.message)) return Response.json({ error: "Event, ticket type, or batch not found." }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
    if (error.message === "TICKET_CAPACITY_EXCEEDED") return Response.json({ error: "This quantity exceeds the remaining ticket capacity." }, { status: 409, headers: { "Cache-Control": "private, no-store" } });
    if (["TICKETING_NOT_OPEN", "TICKET_TIER_INACTIVE", "TICKET_TIER_PRICE_REQUIRED", "TICKET_TIER_PRICE_INVALID", "TICKET_SALE_NOT_STARTED", "TICKET_SALE_ENDED"].includes(error.message)) return Response.json({ error: "This ticket type is not currently available for issuance." }, { status: 409, headers: { "Cache-Control": "private, no-store" } });
    if (error.message === "PHYSICAL_TICKET_BATCH_MODE_MISMATCH") return Response.json({ error: "This request belongs to a different ticket batch mode. Start a new batch request." }, { status: 409, headers: { "Cache-Control": "private, no-store" } });
    if (error.message === "PHYSICAL_TICKET_CODE_COLLISION") return Response.json({ error: "Unable to generate unique ticket codes. Retry this batch request." }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
    return Response.json({ error: "Ticket PDF could not be prepared. Retry this same batch to finish issuance." }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
