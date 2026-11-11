import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { attachVotePesapalTracking, findPendingPesapalVote } from "@/modules/voting";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { getPesapalConfig, normalizePesapalBillingAddress, submitPesapalOrder } from "@/lib/pesapal";
import { isPaymentProviderEnabled } from "@/lib/paymentProviderAvailability";

export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!isPaymentProviderEnabled("PESAPAL")) return NextResponse.json({ error: "Pesapal checkout is disabled. Use PayHero." }, { status: 410 });
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const limit = await checkRateLimit(`pesapal-vote:${userId}`, 10, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const { voteId } = await request.json();
    const vote = await findPendingPesapalVote(voteId, userId);
    if (!vote) return NextResponse.json({ error: "Vote is not available for Pesapal payment" }, { status: 400 });

    const { ipnId } = getPesapalConfig();
    const origin = new URL(request.url).origin;
    const merchantReference = `VOTE-${vote.id}-${Date.now()}`;
    const billingAddress = normalizePesapalBillingAddress({ phone: vote.phoneNumber });
    const result = await submitPesapalOrder({
      id: merchantReference,
      currency: "KES",
      amount: Number((vote.totalPrice / 100).toFixed(2)),
      description: `NexaAfriqa vote ${vote.id}`,
      callback_url: `${origin}/api/pesapal/callback`,
      cancellation_url: process.env.PESAPAL_CANCEL_URL?.trim() || `${origin}/votes?payment=cancelled`,
      notification_id: ipnId,
      billing_address: billingAddress,
    });
    if (!result.order_tracking_id || !result.redirect_url) throw new Error("Pesapal did not return a payment redirect URL");

    await attachVotePesapalTracking(vote.id, String(result.order_tracking_id), merchantReference);
    return NextResponse.json({ redirectUrl: result.redirect_url, trackingId: result.order_tracking_id });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Pesapal vote checkout failed" }, { status: 500 });
  }
}
