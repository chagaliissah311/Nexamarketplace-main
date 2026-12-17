import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/adminAuth";
import { createAuditLog } from "@/modules/administration";
import { createEventContestant, listContestantEvents, listEventContestants, updateEventContestant } from "@/modules/contestants";

const createSchema = z.object({
  eventId: z.string().trim().min(1).max(128),
  name: z.string().trim().min(1).max(160),
  email: z.string().trim().email().max(320),
  phone: z.string().trim().max(40).optional().nullable(),
});
const updateSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status"), eventId: z.string().trim().min(1).max(128), contestantId: z.string().trim().min(1).max(128), isActive: z.boolean() }),
  z.object({ action: z.literal("regenerate-code"), eventId: z.string().trim().min(1).max(128), contestantId: z.string().trim().min(1).max(128) }),
]);

export const dynamic = "force-dynamic";

function unauthorized(admin) {
  return NextResponse.json({ error: admin.reason }, { status: admin.userId ? 403 : 401 });
}

export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return unauthorized(admin);
  try {
    const eventId = new URL(request.url).searchParams.get("eventId") || "";
    const events = await listContestantEvents();
    const result = eventId ? await listEventContestants(eventId) : null;
    return NextResponse.json({ events, ...(result || { event: null, contestants: [] }) }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error.message === "CONTESTANT_EVENT_NOT_FOUND") return NextResponse.json({ error: "Event not found" }, { status: 404 });
    return NextResponse.json({ error: "Unable to load contestant records" }, { status: 500 });
  }
}

export async function POST(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return unauthorized(admin);
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid event, contestant name, email, and optional phone" }, { status: 400 });

  try {
    const contestant = await createEventContestant({ ...parsed.data, createdByUserId: admin.userId });
    await createAuditLog({
      userId: admin.userId,
      entityType: "EVENT_CONTESTANT",
      entityId: contestant.id,
      action: "EVENT_CONTESTANT_CREATED",
      details: { eventId: contestant.eventId, referralCode: contestant.referralCode },
    });
    return NextResponse.json({ contestant }, { status: 201 });
  } catch (error) {
    if (error.message === "CONTESTANT_EVENT_NOT_FOUND") return NextResponse.json({ error: "Select an event enabled for ticket sales" }, { status: 400 });
    return NextResponse.json({ error: "Unable to create contestant" }, { status: 500 });
  }
}

export async function PATCH(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return unauthorized(admin);
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid contestant update" }, { status: 400 });

  try {
    const input = parsed.data;
    const contestant = await updateEventContestant({
      eventId: input.eventId,
      contestantId: input.contestantId,
      isActive: input.action === "status" ? input.isActive : undefined,
      regenerateCode: input.action === "regenerate-code",
    });
    await createAuditLog({
      userId: admin.userId,
      entityType: "EVENT_CONTESTANT",
      entityId: contestant.id,
      action: input.action === "status"
        ? (input.isActive ? "EVENT_CONTESTANT_ACTIVATED" : "EVENT_CONTESTANT_DEACTIVATED")
        : "EVENT_CONTESTANT_CODE_REGENERATED",
      details: { eventId: contestant.eventId, referralCode: contestant.referralCode },
    });
    return NextResponse.json({ contestant });
  } catch (error) {
    if (error.message === "CONTESTANT_NOT_FOUND") return NextResponse.json({ error: "Contestant not found for this event" }, { status: 404 });
    return NextResponse.json({ error: "Unable to update contestant" }, { status: 500 });
  }
}
