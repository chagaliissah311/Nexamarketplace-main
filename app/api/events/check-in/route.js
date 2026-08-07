import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/events/check-in" });

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const ticketCode = body?.ticketCode?.toString().trim();
    const checkedInBy = body?.checkedInBy?.toString().trim() || userId;

    if (!ticketCode) {
      return NextResponse.json({ error: "Ticket code is required" }, { status: 400 });
    }

    const ticket = await prisma.ticket.findUnique({
      where: { ticketCode },
      include: { event: { select: { id: true, title: true, venue: true, startsAt: true } } },
    });

    if (!ticket) {
      return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
    }

    if (ticket.status === "USED") {
      return NextResponse.json({ error: "Ticket already checked in" }, { status: 409 });
    }

    const checkIn = await prisma.$transaction(async (tx) => {
      const updatedTicket = await tx.ticket.update({
        where: { id: ticket.id },
        data: {
          status: "USED",
          checkedInAt: new Date(),
          checkedInBy,
        },
      });

      return tx.eventCheckIn.create({
        data: {
          eventId: ticket.eventId,
          ticketId: ticket.id,
          checkedInBy,
        },
      });
    });

    return NextResponse.json({ ok: true, checkIn, ticket: { ...ticket, status: "USED", checkedInAt: new Date() } });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Ticket check-in error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
