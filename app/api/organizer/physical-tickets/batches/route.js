import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import {
  finalizePhysicalTicketBatch,
  getPhysicalTicketBatchForIssue,
  preparePhysicalTicketBatch,
} from "@/modules/ticketing";

export const dynamic = "force-dynamic";

function isValidText(value, maxLength) {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= maxLength;
}

export async function POST(request) {
  if (process.env.PHYSICAL_TICKETS_ENABLED !== "true") {
    return Response.redirect(new URL("/api/tickets/download", request.url), 307);
  }

  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const quantity = Number(body?.quantity);
  const requestId = typeof body?.requestId === "string" ? body.requestId.trim() : "";
  const label = typeof body?.label === "string" ? body.label.trim() : "";
  const sellerId = typeof body?.sellerId === "string" ? body.sellerId.trim() : "";
  const batchId = typeof body?.batchId === "string" ? body.batchId.trim() : "";
  const eventId = typeof body?.eventId === "string" ? body.eventId.trim() : "";
  const tierId = typeof body?.tierId === "string" ? body.tierId.trim() : "";

  if (
    !/^[a-zA-Z0-9_-]{16,100}$/.test(requestId)
    || !Number.isInteger(quantity)
    || quantity < 1
    || quantity > 2000
    || label.length > 100
    || sellerId.length > 128
    || (batchId ? batchId.length > 128 : (!isValidText(eventId, 128) || !isValidText(tierId, 128)))
  ) {
    return NextResponse.json({ error: "Choose a ticket type and a quantity from 1 to 2,000." }, { status: 400 });
  }

  try {
    let batch;
    if (batchId) {
      batch = await getPhysicalTicketBatchForIssue(userId, batchId, { payFirst: true });
    } else {
      batch = await preparePhysicalTicketBatch(userId, {
        eventId,
        tierId,
        quantity,
        requestId,
        payFirst: true,
        ...(label ? { label } : {}),
        ...(sellerId ? { sellerId } : {}),
      });
    }

    if (
      batch.tierPriceKes == null
      || !batch.tickets.length
      || batch.tickets.some((ticket) => !ticket.shortCode)
    ) {
      return NextResponse.json({ error: "This ticket batch is not available for pay-first issuance." }, { status: 409 });
    }
    if (batch.status !== "READY") batch = await finalizePhysicalTicketBatch(batch.id);

    const warnings = [];
    if (batch.quantity % 10 !== 0) warnings.push("For easier printing, choose a quantity in multiples of 10.");
    if (batch.quantity > 500) warnings.push("This batch will need to be split into smaller PDF files when downloaded.");
    return NextResponse.json({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      quantity: batch.quantity,
      warnings,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error.message === "TICKET_ISSUE_FORBIDDEN") {
      return NextResponse.json({ error: "Organizer permission required to issue physical tickets." }, { status: 403 });
    }
    if (["EVENT_NOT_FOUND", "TICKET_BATCH_NOT_FOUND", "TICKET_TIER_NOT_FOUND"].includes(error.message)) {
      return NextResponse.json({ error: "Event, ticket type, or batch not found." }, { status: 404 });
    }
    if (error.message === "TICKET_CAPACITY_EXCEEDED") {
      return NextResponse.json({ error: "This quantity exceeds the remaining ticket capacity." }, { status: 409 });
    }
    if ([
      "TICKETING_NOT_OPEN",
      "TICKET_TIER_INACTIVE",
      "TICKET_TIER_PRICE_REQUIRED",
      "TICKET_TIER_PRICE_INVALID",
      "TICKET_SALE_NOT_STARTED",
      "TICKET_SALE_ENDED",
    ].includes(error.message)) {
      return NextResponse.json({ error: "This ticket type is not currently available for issuance." }, { status: 409 });
    }
    if (error.message === "PHYSICAL_TICKET_BATCH_MODE_MISMATCH") {
      return NextResponse.json({ error: "This request belongs to a different ticket batch mode. Start a new batch request." }, { status: 409 });
    }
    if (error.message === "PHYSICAL_TICKET_CODE_COLLISION") {
      return NextResponse.json({ error: "Unable to generate unique ticket codes. Retry this batch request." }, { status: 503 });
    }
    return NextResponse.json({ error: "Ticket batch could not be prepared. Retry this same batch." }, { status: 503 });
  }
}
