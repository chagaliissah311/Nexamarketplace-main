import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { initiatePayHeroPayment } from "@/lib/payhero";
import { attachVotePayHeroTracking, findPendingPayHeroVote } from "@/modules/voting";
import { isPaymentProviderEnabled } from "@/lib/paymentProviderAvailability";

export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!isPaymentProviderEnabled("PAYHERO")) {
    return NextResponse.json({ error: "PayHero checkout is temporarily unavailable." }, { status: 503 });
  }
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const limit = await checkRateLimit(`payhero-vote:${userId}`, 10, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    const { voteId } = await request.json();
    const vote = await findPendingPayHeroVote(voteId, userId);
    if (!vote) return NextResponse.json({ error: "Vote is not available for PayHero payment" }, { status: 400 });
    const reference = `VOTE-${vote.id}-${Date.now()}`;
    const result = await initiatePayHeroPayment({
      amount: Number(vote.totalPrice) / 100,
      phone: vote.phoneNumber,
      reference,
      callbackUrl: process.env.PAYHERO_CALLBACK_URL?.trim() || `${new URL(request.url).origin}/api/payhero/callback`,
    });
    await attachVotePayHeroTracking(vote.id, reference, result.CheckoutRequestID, result.reference);
    return NextResponse.json({ success: true, reference, checkoutRequestId: result.CheckoutRequestID, redirectUrl: `${new URL(request.url).origin}/votes?payment=processing` });
  } catch (error) {
    return NextResponse.json({ error: error.message || "PayHero vote checkout failed" }, { status: 500 });
  }
}
