import { auth } from "@clerk/nextjs/server";
import { getOrganizerTicketSheet } from "@/modules/ticketing";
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
    if (tickets.length > 500) return Response.json({ error: "This PDF exceeds the 500 ticket limit. Contact the event organizer for assistance." }, { status: 413 });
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
