import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import { checkRateLimit } from "@/lib/redisRateLimiter";

async function accessibleDispute(id, userId) {
  return prisma.dispute.findFirst({
    where: {
      id,
      OR: [{ openedBy: userId }, { order: { userId } }, { order: { store: { userId } } }],
    },
    include: { evidence: { orderBy: { createdAt: "asc" } }, timeline: { orderBy: { createdAt: "asc" } } },
  });
}

export async function GET(_request, { params }) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const dispute = await accessibleDispute(id, userId);
  if (!dispute) return NextResponse.json({ error: "Dispute not found" }, { status: 404 });
  return NextResponse.json({ evidence: dispute.evidence, timeline: dispute.timeline });
}

export async function POST(request, { params }) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const ip = request.headers.get("x-forwarded-for") || "global";
  const limit = await checkRateLimit(`dispute-evidence:${userId}:${ip}`, 10, 60_000);
  if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  const { id } = await params;
  const dispute = await accessibleDispute(id, userId);
  if (!dispute) return NextResponse.json({ error: "Dispute not found" }, { status: 404 });
  if (["RESOLVED_BUYER", "RESOLVED_VENDOR", "CANCELLED"].includes(dispute.status)) {
    return NextResponse.json({ error: "This dispute is closed" }, { status: 409 });
  }
  const body = await request.json();
  const kind = String(body.kind || "NOTE").trim().toUpperCase().slice(0, 30);
  const note = String(body.note || "").trim().slice(0, 4000) || null;
  const url = String(body.url || "").trim().slice(0, 2000) || null;
  if (!note && !url) return NextResponse.json({ error: "note or url is required" }, { status: 400 });
  if (url) {
    try { if (new URL(url).protocol !== "https:") throw new Error(); }
    catch { return NextResponse.json({ error: "Evidence URL must use HTTPS" }, { status: 400 }); }
  }
  const evidence = await prisma.$transaction(async (tx) => {
    const item = await tx.disputeEvidence.create({ data: { disputeId: id, submittedBy: userId, kind, note, url } });
    await tx.disputeTimeline.create({ data: { disputeId: id, actorId: userId, action: "EVIDENCE_ADDED", note: kind } });
    return item;
  });
  return NextResponse.json({ evidence }, { status: 201 });
}
