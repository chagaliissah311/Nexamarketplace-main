import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { assignEventStaff, deactivateEventStaff, getEventStaffAdministration } from "@/modules/entertainment";

export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: admin.userId ? 403 : 401 });
  const eventId = new URL(request.url).searchParams.get("eventId");
  const { events, staff } = await getEventStaffAdministration(eventId);
  return NextResponse.json({ events, staff });
}

export async function POST(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: admin.userId ? 403 : 401 });
  const limit = await checkRateLimit(`admin-event-staff:${admin.userId}`, 30, 60_000);
  if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  const body = await request.json();
  const eventId = String(body.eventId || "").trim();
  const userId = String(body.userId || "").trim();
  const role = String(body.role || "SCANNER").trim().toUpperCase();
  if (!eventId || !userId || !["SCANNER", "MANAGER"].includes(role)) return NextResponse.json({ error: "Valid eventId, userId and role are required" }, { status: 400 });
  const staff = await assignEventStaff(eventId, userId, role);
  if (!staff) return NextResponse.json({ error: "Event or user not found" }, { status: 404 });
  return NextResponse.json({ staff }, { status: 201 });
}

export async function DELETE(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: admin.userId ? 403 : 401 });
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
  if (!await deactivateEventStaff(id)) return NextResponse.json({ error: "Staff assignment not found" }, { status: 404 });
  return NextResponse.json({ disabled: true });
}
