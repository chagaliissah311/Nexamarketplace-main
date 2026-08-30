import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import logger from "@/lib/logger";
import { createStandaloneEvent, getPublicEvent, listEvents } from "@/modules/entertainment/index.js";

const log = logger.child({ route: "/api/events" });

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || "PUBLISHED";
    const slug = searchParams.get("slug");
    if (slug) {
      const event = await getPublicEvent(slug, searchParams.get("utm_campaign"));
      if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });
      return NextResponse.json({ event }, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=300" } });
    }
    const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit")) || 20));

    const events = await listEvents({ status, limit });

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
    const event = await createStandaloneEvent(await request.json());

    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    if (error.message === "EVENT_SLUG_EXISTS") return NextResponse.json({ error: "An event with this slug already exists" }, { status: 409 });
    log.warn({ err: error }, "Event POST failed");
    return NextResponse.json({ error: error.message || "Invalid event" }, { status: 400 });
  }
}
