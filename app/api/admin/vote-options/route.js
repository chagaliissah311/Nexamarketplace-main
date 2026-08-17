import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/admin/vote-options" });

export const dynamic = "force-dynamic";

export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category") || undefined;
    const includeArchived = searchParams.get("includeArchived") === "true";

    const where = {};
    if (category) where.category = category;
    if (!includeArchived) {
      where.isArchived = false;
    }

    const options = await prisma.voteOption.findMany({
      where,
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
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(
      { options: options || [] },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    log.error({ err: error }, "VoteOption GET failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason }, { status: 401 });
  }

  try {
    const clientIp = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown";
    const rl = await checkRateLimit(`admin:vote-options:${admin.userId}`, 30, 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const body = await request.json();
    const { name, category, bio, imageUrl, isActive = true } = body;

    if (!name || !category) {
      return NextResponse.json({ error: "name and category are required" }, { status: 400 });
    }

    const trimmed = String(name).trim();
    const lowercased = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60);

    const created = await prisma.voteOption.create({
      data: {
        id: lowercased || undefined,
        name: trimmed,
        category,
        bio: bio ? String(bio).trim() : null,
        imageUrl: imageUrl ? String(imageUrl).trim() : null,
        isActive: Boolean(isActive),
      },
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

    return NextResponse.json({ option: created }, { status: 201 });
  } catch (error) {
    log.error({ err: error }, "VoteOption POST failed");
    const msg = error?.code === "P2002" ? "An option with this name already exists" : sanitizeErrorMessage(error);
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const pollId = searchParams.get("pollId");
    const id = searchParams.get("id");

    if (pollId) {
      const result = await prisma.voteOption.deleteMany({
        where: { pollId, voteCount: 0 },
      });
      return NextResponse.json({ success: true, deleted: result.count });
    }

    if (!id) {
      return NextResponse.json({ error: "id or pollId is required" }, { status: 400 });
    }

    const option = await prisma.voteOption.findUnique({
      where: { id },
      select: { id: true, voteCount: true },
    });

    if (!option) {
      return NextResponse.json({ error: "Option not found" }, { status: 404 });
    }

    if (option.voteCount > 0) {
      return NextResponse.json({ error: "Cannot delete option with existing votes. Archive it instead." }, { status: 400 });
    }

    await prisma.voteOption.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    log.error({ err: error }, "VoteOption DELETE failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}
