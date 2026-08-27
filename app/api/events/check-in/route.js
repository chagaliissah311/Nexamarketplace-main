import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import logger from "@/lib/logger";
import { checkRateLimit } from "@/lib/redisRateLimiter";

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
    const checkedInBy = userId;

    if (!ticketCode) {
      return NextResponse.json({ error: "Ticket code is required" }, { status: 400 });
    }

    const ticket = await prisma.ticket.findUnique({
      where: { ticketCode },
      include: {
        event: {
          select: {
            id: true, title: true, venue: true, startsAt: true,
            store: { select: { userId: true } },
            staff: { where: { userId, isActive: true }, select: { id: true } },
          },
        },
      },
    });

    if (!ticket) {
      return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
    }

    const checkIn = await prisma.$transaction(async (tx) => {
      // Conditional update makes two scanners racing for one ticket safe.
      const consumed = await tx.ticket.updateMany({
        where: { id: ticket.id, status: { not: "USED" } },
        data: {
          status: "USED",
          checkedInAt: new Date(),
          checkedInBy,
        },
      });

      if (consumed.count !== 1) throw new Error("TICKET_ALREADY_USED");

      return tx.eventCheckIn.create({
        data: {
          eventId: ticket.eventId,
          ticketId: ticket.id,
          checkedInBy,
        },
      });
    });

    return NextResponse.json({ ok: true, checkIn, ticket: { ...ticket, status: "USED" } });
  } catch (error) {
    if (error?.message === "TICKET_ALREADY_USED" || error?.code === "P2002") {
      return NextResponse.json({ error: "Ticket already checked in" }, { status: 409 });
    }

    const actor = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    const authorized = actor?.role === "ADMIN" || ticket.event.store?.userId === userId || ticket.event.staff.length > 0;
    if (!authorized) return NextResponse.json({ error: "Event staff permission required" }, { status: 403 });
    log.error({ error: { message: error.message, stack: error.stack } }, "Ticket check-in error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
