import { NextResponse } from "next/server";
import { createVoteOption, deleteEmptyPollOptions, deleteVoteOption, listVoteOptions } from "@/modules/voting";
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

    const options = await listVoteOptions({ category, includeArchived });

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

    const created = await createVoteOption({ name, category, bio, imageUrl, isActive }, { useNameAsId: true });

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
      const deleted = await deleteEmptyPollOptions(pollId);
      return NextResponse.json({ success: true, deleted });
    }

    if (!id) {
      return NextResponse.json({ error: "id or pollId is required" }, { status: 400 });
    }

    const result = await deleteVoteOption(id);
    if (result.status === "NOT_FOUND") {
      return NextResponse.json({ error: "Option not found" }, { status: 404 });
    }
    if (result.status === "HAS_VOTES") {
      return NextResponse.json({ error: "Cannot delete option with existing votes. Archive it instead." }, { status: 400 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    log.error({ err: error }, "VoteOption DELETE failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}
