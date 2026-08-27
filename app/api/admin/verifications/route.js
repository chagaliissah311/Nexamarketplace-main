import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";
import { invalidateCacheTag } from "@/lib/cache";

const STATUSES = ["PENDING", "APPROVED", "REJECTED"];

export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: 401 });
  const status = new URL(request.url).searchParams.get("status")?.toUpperCase();
  const verifications = await prisma.verificationProfile.findMany({
    where: status && STATUSES.includes(status) ? { identityStatus: status } : {},
    include: { user: { select: { id: true, name: true, email: true, store: { select: { id: true, name: true, storeType: true } } } }, auditLogs: { orderBy: { createdAt: "desc" }, take: 10 } },
    orderBy: [{ identityStatus: "asc" }, { updatedAt: "desc" }],
    take: 200,
  });
  return NextResponse.json({ verifications });
}

export async function PATCH(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: 401 });
  const body = await request.json();
  const status = String(body.status || "").toUpperCase();
  const reason = String(body.reason || "").trim().slice(0, 500);
  if (!body.id || !STATUSES.includes(status)) return NextResponse.json({ error: "Valid verification and status are required" }, { status: 400 });
  if (status === "REJECTED" && !reason) return NextResponse.json({ error: "A rejection reason is required" }, { status: 400 });
  const existing = await prisma.verificationProfile.findUnique({ where: { id: body.id } });
  if (!existing) return NextResponse.json({ error: "Verification not found" }, { status: 404 });
  const verification = await prisma.$transaction(async (tx) => {
    const updated = await tx.verificationProfile.update({ where: { id: body.id }, data: {
      identityStatus: status,
      phoneVerified: status === "APPROVED" ? Boolean(body.phoneVerified) : false,
      payoutVerified: status === "APPROVED" ? Boolean(body.payoutVerified) : false,
      verifiedAt: status === "APPROVED" ? new Date() : null,
      reviewedBy: admin.userId,
    } });
    await tx.verificationAudit.create({ data: { verificationId: body.id, actorId: admin.userId, fromStatus: existing.identityStatus, toStatus: status, reason: reason || null } });
    return updated;
  });
  await Promise.all([
    invalidateCacheTag("products"),
    invalidateCacheTag("cache:products:keys"),
  ]);
  return NextResponse.json({ verification });
}
