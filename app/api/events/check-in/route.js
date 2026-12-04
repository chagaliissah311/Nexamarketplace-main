import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import logger from "@/lib/logger";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { checkInTicket, getEventOperations } from "@/modules/ticketing/index.js";

const log = logger.child({ route: "/api/events/check-in" });

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const params = new URL(request.url).searchParams;
    const eventId = params.get("eventId");
    if (!eventId) return NextResponse.json({ error: "eventId is required" }, { status: 400 });
    const data = await getEventOperations(userId, eventId);
    if (params.get("format") === "csv") {
      const escape = (value) => `"${String(value || "").replace(/"/g, '""')}"`;
      const rows = [["Ticket", "Attendee", "Email", "Tier", "Status", "Checked in at"], ...data.tickets.map((ticket) => [ticket.ticketCode, ticket.attendeeName, ticket.attendeeEmail, ticket.tier?.name, ticket.status, ticket.checkIn?.checkedInAt || ""])];
      return new Response(rows.map((row) => row.map(escape).join(",")).join("\r\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="attendees-${eventId}.csv"` } });
    }
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error.message === "TICKET_FORBIDDEN") return NextResponse.json({ error: "Event staff permission required" }, { status: 403 });
    if (error.message === "EVENT_NOT_FOUND") return NextResponse.json({ error: "Event not found" }, { status: 404 });
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "global";
    const limit = await checkRateLimit(`event-check-in:${userId}:${ip}`, 120, 60_000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const body = await request.json();
    const ticketCode = body?.ticketCode?.toString().trim();
    const result = await checkInTicket(userId, ticketCode, body?.eventId);
    if (result?.alreadyUsed) {
      return NextResponse.json({
        ok: false,
        alreadyUsed: true,
        checkedInAt: result.checkedInAt,
        ticket: result.ticket,
      }, { status: 409 });
    }
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error?.message === "TICKET_ALREADY_USED" || error?.code === "P2002") {
      return NextResponse.json({ error: "Ticket already checked in" }, { status: 409 });
    }
    if (error?.message === "TICKET_NOT_ACTIVE") return NextResponse.json({ error: "Ticket is not active and cannot be checked in yet" }, { status: 409 });
    if (error?.message === "TICKET_UNPAID") return NextResponse.json({ error: "UNPAID", status: "UNPAID" }, { status: 409 });
    if (error?.message === "TICKET_VOIDED") return NextResponse.json({ error: "VOIDED", status: "VOID" }, { status: 409 });

    if (error?.message === "TICKET_CODE_REQUIRED") return NextResponse.json({ error: "Ticket code is required" }, { status: 400 });
    if (error?.message === "TICKET_NOT_FOUND") return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
    if (error?.message === "TICKET_WRONG_EVENT") return NextResponse.json({ error: "Ticket belongs to a different event" }, { status: 409 });
    if (error?.message === "TICKET_FORBIDDEN") return NextResponse.json({ error: "Event staff permission required" }, { status: 403 });
    log.error({ error: { message: error.message, stack: error.stack } }, "Ticket check-in error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
