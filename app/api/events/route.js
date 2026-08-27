import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { requireAdmin } from "@/lib/adminAuth";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/events" });

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || "PUBLISHED";
    const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit")) || 20));

    const events = await prisma.event.findMany({
      where: { status, ticketingEnabled: true },
      orderBy: { startsAt: "asc" },
      take: limit,
      include: {
        sessions: { select: { id: true, title: true, startsAt: true, endsAt: true, capacity: true } },
        ticketTiers: { select: { id: true, name: true, price: true, capacity: true, soldCount: true, isActive: true }, where: { isActive: true } },
        _count: { select: { tickets: true } },
      },
    });

    return NextResponse.json({ events: events || [] }, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } });
  } catch (error) {
    log.error({ err: error }, "Events GET failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason || "Unauthorized" }, { status: 401 });
  }
  try {
    const body = await request.json();
    const { title, slug, description, venue, startsAt, endsAt, eventStatus = "DRAFT", ticketingEnabled = true } = body;

    if (!title || !slug || !startsAt) {
      return NextResponse.json({ error: "title, slug, and startsAt are required" }, { status: 400 });
    }

    const existing = await prisma.event.findUnique({ where: { slug }, select: { id: true } });
    if (existing) {
      return NextResponse.json({ error: "An event with this slug already exists" }, { status: 409 });
    }

    const event = await prisma.event.create({
      data: {
        title,
        slug,
        description: description || null,
        venue: venue || null,
        startsAt: new Date(startsAt),
        endsAt: endsAt ? new Date(endsAt) : null,
        status: eventStatus || "DRAFT",
        ticketingEnabled,
      },
      include: { sessions: true, ticketTiers: true },
    });

    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    log.error({ err: error }, "Event POST failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 400 });
  }
}
