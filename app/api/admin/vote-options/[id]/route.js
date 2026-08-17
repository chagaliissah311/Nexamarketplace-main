import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/admin/vote-options/[id]" });

export const dynamic = "force-dynamic";

export async function PATCH(request, { params }) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason }, { status: 401 });
  }

  try {
    const { id } = await params;
    if (!id || typeof id !== "string") {
      return NextResponse.json({ error: "Valid id is required" }, { status: 400 });
    }

    const clientIp = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown";
    const rl = await checkRateLimit(`admin:vote-options:${admin.userId}`, 30, 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const body = await request.json();
    const allowedFields = ["name", "category", "bio", "imageUrl", "isActive", "isArchived"];
    const updates = {};
    for (const key of allowedFields) {
      if (key in body) {
        if (key === "name") updates.name = String(body.name).trim();
        else if (key === "bio") updates.bio = body.bio ? String(body.bio).trim() : null;
        else if (key === "imageUrl") updates.imageUrl = body.imageUrl ? String(body.imageUrl).trim() : null;
        else if (key === "isActive" || key === "isArchived") updates[key] = Boolean(body[key]);
        else updates[key] = body[key];
      }
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "No valid fields provided" }, { status: 400 });
    }

    const updated = await prisma.voteOption.update({
      where: { id },
      data: updates,
      select: {
        id: true,
        name: true,
        category: true,
        bio: true,
        imageUrl: true,
        voteCount: true,
        totalRevenue: true,
        isActive: true,
        isArchived: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({ option: updated }, { status: 200 });
  } catch (error) {
    log.error({ err: error }, "VoteOption PATCH failed");
    const msg = error?.code === "P2025" ? "Option not found" : sanitizeErrorMessage(error);
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE(request, { params }) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason }, { status: 401 });
  }

  try {
    const { id } = await params;
    if (!id || typeof id !== "string") {
      return NextResponse.json({ error: "Valid id is required" }, { status: 400 });
    }

    const existing = await prisma.voteOption.findUnique({ where: { id }, select: { id: true, voteCount: true } });
    if (!existing) {
      return NextResponse.json({ error: "Option not found" }, { status: 404 });
    }

    if (existing.voteCount > 0) {
      return NextResponse.json(
        { error: `Cannot delete: ${existing.voteCount} vote(s) already cast. Archive it instead.` },
        { status: 400 }
      );
    }

    await prisma.voteOption.delete({ where: { id } });
    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    log.error({ err: error }, "VoteOption DELETE failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 400 });
  }
}
