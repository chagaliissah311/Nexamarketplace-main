import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { getPhysicalTicketBatchForIssue } from "@/modules/ticketing";

export const dynamic = "force-dynamic";

export async function GET(request, context) {
  if (process.env.PHYSICAL_TICKETS_ENABLED !== "true") {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { batchId } = await context.params;
  if (!batchId || batchId.length > 128) {
    return NextResponse.json({ error: "Ticket batch not found." }, { status: 404 });
  }

  try {
    const batch = await getPhysicalTicketBatchForIssue(userId, batchId, { payFirst: true });
    if (batch.status !== "READY") {
      return NextResponse.json({ error: "This ticket batch is not ready for printing." }, { status: 409 });
    }
    if (
      batch.tierPriceKes == null
      || batch.tickets.some((ticket) => !ticket.shortCode)
    ) {
      return NextResponse.json({ error: "This ticket batch is not available for printing." }, { status: 409 });
    }

    const siteUrl = process.env.NEXT_PUBLIC_BASE_URL?.trim() || "";
    return NextResponse.json({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      label: batch.label,
      quantity: batch.quantity,
      siteUrl,
      event: {
        title: batch.event.title,
        organizerName: batch.event.organizerName,
        venue: batch.event.venue,
        startsAt: batch.event.startsAt,
        store: batch.event.store ? { name: batch.event.store.name, logo: batch.event.store.logo } : null,
      },
      tier: {
        id: batch.tier.id,
        name: batch.tier.name,
      },
      tierPriceKes: Number(batch.tierPriceKes),
      tickets: batch.tickets.map((ticket) => ({
          id: ticket.id,
          shortCode: ticket.shortCode,
        })),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error.message === "TICKET_ISSUE_FORBIDDEN") {
      return NextResponse.json({ error: "Organizer permission required." }, { status: 403 });
    }
    if (error.message === "TICKET_BATCH_NOT_FOUND") {
      return NextResponse.json({ error: "Ticket batch not found." }, { status: 404 });
    }
    if (error.message === "PHYSICAL_TICKET_BATCH_MODE_MISMATCH") {
      return NextResponse.json({ error: "This ticket batch is not pay-first." }, { status: 409 });
    }
    return NextResponse.json({ error: "Unable to load this ticket batch." }, { status: 503 });
  }
}
