import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { getPesapalConfig, normalizePesapalBillingAddress, submitPesapalOrder } from "@/lib/pesapal";
import { createPendingContributionOrder, prepareContributionPesapalCheckout } from "@/modules/contributions/index.js";

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const limit = await checkRateLimit(`pesapal-contribution:${userId}`, 10, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    const { contributionId } = await request.json();
    if (!contributionId) return NextResponse.json({ error: "contributionId is required" }, { status: 400 });

    const order = await createPendingContributionOrder(contributionId, userId, "PESAPAL");
    const checkout = await prepareContributionPesapalCheckout(order.id, userId);
    const { ipnId } = getPesapalConfig();
    const origin = new URL(request.url).origin;
    const merchantReference = `STUDY-${order.id}-${Date.now()}`;
    const callbackUrl = new URL(
      process.env.PESAPAL_CALLBACK_URL?.trim() || `${origin}/api/pesapal/callback`,
      origin
    );
    callbackUrl.searchParams.set("contributionId", contributionId);
    const billingAddress = normalizePesapalBillingAddress({ email: checkout.email });
    const result = await submitPesapalOrder({
      id: merchantReference,
      currency: "KES",
      amount: Number(order.amount),
      description: `NexaAfriqa study material ${contributionId}`,
      callback_url: callbackUrl.toString(),
      cancellation_url: process.env.PESAPAL_CANCEL_URL?.trim() || `${origin}/study/${`contribution-${contributionId}`}?payment=cancelled`,
      notification_id: ipnId,
      billing_address: billingAddress,
    });
    if (!result.order_tracking_id || !result.redirect_url) throw new Error("Pesapal did not return a payment redirect URL");
    await checkout.saveTracking(String(result.order_tracking_id), merchantReference);
    return NextResponse.json({ redirectUrl: result.redirect_url, trackingId: result.order_tracking_id });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Study material payment failed" }, { status: 500 });
  }
}
