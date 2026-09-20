import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getPaymentTestUser } from "@/lib/paymentTestAuth";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { initiatePayHeroPayment } from "@/lib/payhero";
import { attachVotePayHeroTracking, findPendingPayHeroVote } from "@/modules/voting";

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    // Temporary sandbox fallback: explicit test key, account and expiry required.
    const body = await request.json();
    const { voteId } = body;
    let clerkUserId = null;
    try {
      clerkUserId = (await auth()).userId;
    } catch {
      // In test mode Clerk auth may be unavailable; fall back below.
    }
    const userId = clerkUserId || getPaymentTestUser(request, body?.userId);
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const limit = await checkRateLimit(`payhero-vote:${userId}`, 10, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const vote = await findPendingPayHeroVote(voteId, userId);
    if (!vote) return NextResponse.json({ error: "Vote is not available for PayHero payment" }, { status: 400 });
    const reference = `VOTE-${vote.id}-${Date.now()}`;
    const result = await initiatePayHeroPayment({
      amount: Number(vote.totalPrice) / 100,
      phone: vote.phoneNumber,
      reference,
      callbackUrl: process.env.PAYHERO_CALLBACK_URL?.trim() || `${new URL(request.url).origin}/api/payhero/callback`,
    });
    await attachVotePayHeroTracking(vote.id, reference, result.CheckoutRequestID);
    return NextResponse.json({ success: true, reference, checkoutRequestId: result.CheckoutRequestID, redirectUrl: `${new URL(request.url).origin}/votes?payment=processing` });
  } catch (error) {
    return NextResponse.json({ error: error.message || "PayHero vote checkout failed" }, { status: 500 });
  }
}
