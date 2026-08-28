import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import prisma from "@/lib/prisma";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";
import { createVoteAuditLog } from "@/modules/voting/index.js";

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

    const vote = await prisma.vote.findUnique({
      where: { id: voteId },
      include: { option: true, transaction: true },
    });

    if (!vote) {
      return NextResponse.json({ error: "Vote not found" }, { status: 404 });
    }

    if (vote.paymentStatus === "REFUNDED") {
      return NextResponse.json({ error: "Vote already refunded" }, { status: 400 });
    }

    if (vote.paymentStatus !== "COMPLETED") {
      return NextResponse.json({ error: "Only completed votes can be refunded" }, { status: 400 });
    }

    const now = new Date();
    const refundAmount = vote.totalPrice;

    await prisma.$transaction(async (tx) => {
      await tx.vote.update({
        where: { id: voteId },
        data: {
          paymentStatus: "REFUNDED",
          updatedAt: now,
        },
      });

      if (vote.transactionId) {
        await tx.voteTransaction.update({
          where: { id: vote.transactionId },
          data: {
            status: "REFUNDED",
            failureReason: reason || "Admin refund",
            processedAt: now,
          },
        });
      }

      if (vote.option) {
        await tx.voteOption.update({
          where: { id: vote.optionId },
          data: {
            voteCount: { decrement: vote.voteCount },
            totalRevenue: { decrement: refundAmount },
          },
        });
      }
    });

    await createVoteAuditLog({
      voteId: vote.id,
      userId: vote.userId,
      optionId: vote.optionId,
      pollId: vote.pollId,
      action: "VOTE_REFUNDED",
      phoneNumber: vote.phoneNumber,
      ipAddress: request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown",
      userAgent: request.headers.get("user-agent") || undefined,
      amount: refundAmount,
      voteCount: vote.voteCount,
      metadata: { reason: reason || "Admin refund", adminId: admin.userId },
    });

    log.info({ voteId, adminId: admin.userId, refundAmount }, "Vote refunded");

    return NextResponse.json({
      success: true,
      message: "Vote refunded successfully",
      refundAmount,
    });
  } catch (error) {
    log.error({ err: error }, "Vote refund failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}
