import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import logger from "@/lib/logger";
import { verifyStkPayment } from "@/lib/mpesaStkQuery";
import { handleVotePaymentSuccess } from "@/modules/voting/index.js";

const log = logger.child({ route: "/api/admin/reconcile-vote" });

export async function POST(request) {
  // Admin auth check - replace with your auth logic
  const authHeader = request.headers.get("authorization");
  const adminSecret = process.env.ADMIN_SECRET;
  
  if (!adminSecret || authHeader !== `Bearer ${adminSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { voteId, checkoutRequestId } = await request.json();

    if (!voteId || typeof voteId !== "string") {
      return NextResponse.json({ error: "voteId is required" }, { status: 400 });
    }

    // Fetch the vote
    const vote = await prisma.vote.findUnique({
      where: { id: voteId },
      include: { option: true, user: true },
    });

    if (!vote) {
      return NextResponse.json({ error: "Vote not found" }, { status: 404 });
    }

    log.info({
      voteId: vote.id,
      currentStatus: vote.paymentStatus,
      checkoutRequestId: vote.checkoutRequestId,
    });

    // If already completed, return success
    if (vote.paymentStatus === "COMPLETED") {
      return NextResponse.json({
        success: true,
        message: "Vote is already completed",
        vote: {
          id: vote.id,
          status: vote.paymentStatus,
          optionName: vote.option?.name,
        },
      });
    }

    // If no checkoutRequestId, can't reconcile
    if (!vote.checkoutRequestId) {
      return NextResponse.json({
        success: false,
        message: "Vote has no checkoutRequestId - payment was never initiated",
        vote: {
          id: vote.id,
          status: vote.paymentStatus,
        },
      });
    }

    // Verify with M-Pesa
    log.info({ checkoutRequestId: vote.checkoutRequestId }, "Verifying with M-Pesa STK query");
    const verification = await verifyStkPayment(vote.checkoutRequestId);

    if (!verification.verified) {
      return NextResponse.json({
        success: false,
        message: "Payment not verified with M-Pesa",
        verification,
      });
    }

    // Extract callback data from verification
    const items = verification.result?.CallbackMetadata?.Item || [];
    const receipt = items.find((item) => item.Name === "MpesaReceiptNumber")?.Value;
    const phone = items.find((item) => item.Name === "PhoneNumber")?.Value;
    const amount = items.find((item) => item.Name === "Amount")?.Value;

    if (!receipt || !amount || !phone) {
      return NextResponse.json({
        success: false,
        message: "Missing payment data in M-Pesa verification",
        missingFields: {
          receipt: !receipt,
          phone: !phone,
          amount: !amount,
        },
      });
    }

    log.info({
      voteId: vote.id,
      receipt,
      amount,
      phone: phone.slice(-4),
    }, "Attempting to reconcile with payment data");

    // Call handleVotePaymentSuccess to reconcile
    const reconciliation = await handleVotePaymentSuccess({
      checkoutRequestId: vote.checkoutRequestId,
      mpesaReceipt: receipt,
      callbackAmount: amount,
      callbackPhone: phone,
      gatewayResponse: verification.result,
    });

    if (reconciliation.success) {
      // Fetch updated vote
      const updatedVote = await prisma.vote.findUnique({ where: { id: voteId } });
      return NextResponse.json({
        success: true,
        message: "Vote successfully reconciled",
        alreadyProcessed: reconciliation.alreadyProcessed,
        vote: {
          id: updatedVote.id,
          status: updatedVote.paymentStatus,
          optionName: vote.option?.name,
          voteCount: updatedVote.voteCount,
        },
      });
    } else {
      return NextResponse.json({
        success: false,
        message: `Reconciliation failed: ${reconciliation.reason}`,
        vote: {
          id: vote.id,
          status: vote.paymentStatus,
        },
      });
    }
  } catch (error) {
    log.error({ error: error.message, stack: error.stack }, "Reconciliation failed with error");
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
