import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";
import { refundVote } from "@/modules/voting/index.js";

const log = logger.child({ route: "/api/admin/votes/refund" });

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) {
      return NextResponse.json({ error: admin.reason }, { status: 401 });
    }

    const body = await request.json();
    const { voteId, reason } = body;

    if (!voteId || typeof voteId !== "string") {
      return NextResponse.json({ error: "voteId is required" }, { status: 400 });
    }

    const result = await refundVote(voteId, {
      reason,
      adminId: admin.userId,
      ipAddress: request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown",
      userAgent: request.headers.get("user-agent") || undefined,
    });
    if (result.status === "NOT_FOUND") {
      return NextResponse.json({ error: "Vote not found" }, { status: 404 });
    }
    if (result.status === "ALREADY_REFUNDED") {
      return NextResponse.json({ error: "Vote already refunded" }, { status: 400 });
    }
    if (result.status === "NOT_COMPLETED") {
      return NextResponse.json({ error: "Only completed votes can be refunded" }, { status: 400 });
    }
    log.info({ voteId, adminId: admin.userId, refundAmount: result.refundAmount }, "Vote refunded");

    return NextResponse.json({
      success: true,
      message: "Vote refunded successfully",
      refundAmount: result.refundAmount,
    });
  } catch (error) {
    log.error({ err: error }, "Vote refund failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}
