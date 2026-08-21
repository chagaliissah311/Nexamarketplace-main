import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { getPesapalConfig, submitPesapalOrder } from "@/lib/pesapal";

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const limit = await checkRateLimit(`pesapal-vote:${userId}`, 10, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const { voteId } = await request.json();
    const vote = await prisma.vote.findFirst({ where: { id: voteId, userId, paymentMethod: "PESAPAL", paymentStatus: "PENDING" } });
    if (!vote) return NextResponse.json({ error: "Vote is not available for Pesapal payment" }, { status: 400 });

    const { ipnId } = getPesapalConfig();
    const origin = new URL(request.url).origin;
    const merchantReference = `VOTE-${vote.id}-${Date.now()}`;
    const result = await submitPesapalOrder({
      id: merchantReference,
      currency: "KES",
      amount: Number((vote.totalPrice / 100).toFixed(2)),
      description: `NexaAfriqa vote ${vote.id}`,
      callback_url: process.env.PESAPAL_CALLBACK_URL?.trim() || `${origin}/api/pesapal/callback`,
      cancellation_url: process.env.PESAPAL_CANCEL_URL?.trim() || `${origin}/votes?payment=cancelled`,
      notification_id: ipnId,
      billing_address: { phone_number: vote.phoneNumber },
    });
    if (!result.order_tracking_id || !result.redirect_url) throw new Error("Pesapal did not return a payment redirect URL");

    await prisma.vote.update({ where: { id: vote.id }, data: { pesapalTrackingId: String(result.order_tracking_id), pesapalMerchantReference: merchantReference } });
    return NextResponse.json({ redirectUrl: result.redirect_url, trackingId: result.order_tracking_id });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Pesapal vote checkout failed" }, { status: 500 });
  }
}
