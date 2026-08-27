import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";
import { checkRateLimit } from "@/lib/redisRateLimiter";

export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: admin.userId ? 403 : 401 });
  const eventId = new URL(request.url).searchParams.get("eventId");
  const [events, staff] = await Promise.all([
    prisma.event.findMany({ take: 100, orderBy: { startsAt: "desc" }, select: { id: true, title: true, startsAt: true } }),
    eventId ? prisma.eventStaff.findMany({ where: { eventId }, include: { user: { select: { name: true, email: true } } } }) : Promise.resolve([]),
  ]);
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
  const [event, user] = await Promise.all([prisma.event.findUnique({ where: { id: eventId }, select: { id: true } }), prisma.user.findUnique({ where: { id: userId }, select: { id: true } })]);
  if (!event || !user) return NextResponse.json({ error: "Event or user not found" }, { status: 404 });
  const staff = await prisma.eventStaff.upsert({ where: { eventId_userId: { eventId, userId } }, update: { role, isActive: true }, create: { eventId, userId, role } });
  return NextResponse.json({ staff }, { status: 201 });
}

export async function DELETE(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: admin.userId ? 403 : 401 });
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
  const updated = await prisma.eventStaff.updateMany({ where: { id }, data: { isActive: false } });
  if (!updated.count) return NextResponse.json({ error: "Staff assignment not found" }, { status: 404 });
  return NextResponse.json({ disabled: true });
}
