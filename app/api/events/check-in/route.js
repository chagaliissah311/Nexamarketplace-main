import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import logger from "@/lib/logger";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { checkInTicket } from "@/modules/ticketing/index.js";

const log = logger.child({ route: "/api/events/check-in" });

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "global";
    const limit = await checkRateLimit(`event-check-in:${userId}:${ip}`, 120, 60_000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const body = await request.json();
    const ticketCode = body?.ticketCode?.toString().trim();
    const result = await checkInTicket(userId, ticketCode);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error?.message === "TICKET_ALREADY_USED" || error?.code === "P2002") {
      return NextResponse.json({ error: "Ticket already checked in" }, { status: 409 });
    }

    if (error?.message === "TICKET_CODE_REQUIRED") return NextResponse.json({ error: "Ticket code is required" }, { status: 400 });
    if (error?.message === "TICKET_NOT_FOUND") return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
    if (error?.message === "TICKET_FORBIDDEN") return NextResponse.json({ error: "Event staff permission required" }, { status: 403 });
    log.error({ error: { message: error.message, stack: error.stack } }, "Ticket check-in error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
