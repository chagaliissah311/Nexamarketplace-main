import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import logger from "@/lib/logger";
import { verifyStkPayment } from "@/lib/mpesaStkQuery";
import { handleVotePaymentSuccess } from "@/services/voting.service";

const log = logger.child({ route: "/api/admin/stuck-votes" });

export async function GET(request) {
  // Admin auth check - replace with your auth logic
  const authHeader = request.headers.get("authorization");
  const adminSecret = process.env.ADMIN_SECRET;
  
  if (!adminSecret || authHeader !== `Bearer ${adminSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const now = new Date();
    const stuckVotes = await prisma.vote.findMany({
      where: {
        paymentStatus: "PROCESSING",
        checkoutRequestId: { not: null },
        paymentExpiresAt: { gte: new Date(now.getTime() - 60 * 60 * 1000) }, // Last 1 hour
      },
      include: { user: { select: { id: true, name: true } }, option: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
    });

    log.info({ stuckVotesCount: stuckVotes.length }, "Found stuck processing votes");

    // Attempt to reconcile each stuck vote
    const reconcilationResults = [];
    for (const vote of stuckVotes) {
      try {
        if (!vote.checkoutRequestId) continue;

        const verification = await verifyStkPayment(vote.checkoutRequestId);
        log.info({
          voteId: vote.id,
          checkoutRequestId: vote.checkoutRequestId,
          verificationResult: verification?.verified,
        });

        if (!verification.verified || !verification.result?.CallbackMetadata?.Item) {
          reconcilationResults.push({
            voteId: vote.id,
            status: "not_verified",
            message: "Payment not verified with M-Pesa",
          });
          continue;
        }

        const items = verification.result.CallbackMetadata.Item || [];
        const receipt = items.find((item) => item.Name === "MpesaReceiptNumber")?.Value;
        const phone = items.find((item) => item.Name === "PhoneNumber")?.Value;
        const amount = items.find((item) => item.Name === "Amount")?.Value;

        if (!receipt || !amount || !phone) {
          reconcilationResults.push({
            voteId: vote.id,
            status: "missing_data",
            message: "Missing receipt, amount, or phone in M-Pesa response",
          });
          continue;
        }

        const reconciliation = await handleVotePaymentSuccess({
          checkoutRequestId: vote.checkoutRequestId,
          mpesaReceipt: receipt,
          callbackAmount: amount,
          callbackPhone: phone,
          gatewayResponse: verification.result,
        });

        if (reconciliation.success) {
          reconcilationResults.push({
            voteId: vote.id,
            status: "reconciled",
            message: "Successfully reconciled stale vote",
            alreadyProcessed: reconciliation.alreadyProcessed,
          });
        } else {
          reconcilationResults.push({
            voteId: vote.id,
            status: "reconciliation_failed",
            message: reconciliation.reason,
          });
        }
      } catch (error) {
        log.error({ voteId: vote.id, error: error.message }, "Failed to reconcile stuck vote");
        reconcilationResults.push({
          voteId: vote.id,
          status: "error",
          message: error.message,
        });
      }
    }

    return NextResponse.json({
      success: true,
      totalStuckVotes: stuckVotes.length,
      stuckVotes: stuckVotes.map((v) => ({
        id: v.id,
        userId: v.userId,
        optionName: v.option?.name,
        checkoutRequestId: v.checkoutRequestId,
        phone: v.phoneNumber.slice(-4),
        amount: v.totalPrice,
        createdAt: v.createdAt,
      })),
      reconcilationResults,
    });
  } catch (error) {
    log.error({ error: error.message }, "Failed to fetch stuck votes");
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
