import { randomUUID } from "node:crypto";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { isPaymentProviderEnabled } from "@/lib/paymentProviderAvailability";
import { initiatePayHeroPayment, validatePayHeroPayment } from "@/lib/payhero";
import { createPendingContributionOrder, saveContributionPayHeroMerchantReference, saveContributionPayHeroReference } from "@/modules/contributions";

export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!isPaymentProviderEnabled("PAYHERO")) return NextResponse.json({ error: "PayHero is temporarily unavailable" }, { status: 503 });
  let order;
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const limit = await checkRateLimit(`payhero-contribution:${userId}`, 10, 60_000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    const { contributionId, phone } = await request.json();
    if (!contributionId || typeof phone !== "string" || !phone.trim()) return NextResponse.json({ error: "contributionId and phone are required" }, { status: 400 });
    validatePayHeroPayment({ amount: 10, phone: phone.trim() });
    order = await createPendingContributionOrder(contributionId, userId, "PAYHERO");
    const merchantReference = `STUDY-${order.id}-${randomUUID()}`;
    const savedMerchant = await saveContributionPayHeroMerchantReference(order.id, userId, merchantReference);
    if (savedMerchant.count !== 1) throw new Error("PAYMENT_REFERENCE_NOT_SAVED");
    const origin = new URL(request.url).origin;
    const result = await initiatePayHeroPayment({ amount: Number(order.amount), phone: phone.trim(), reference: merchantReference, callbackUrl: process.env.PAYHERO_CALLBACK_URL?.trim() || `${origin}/api/payhero/callback` });
    const savedReference = await saveContributionPayHeroReference(order.id, merchantReference, result.reference);
    if (savedReference.count !== 1) throw new Error("PAYMENT_REFERENCE_NOT_SAVED");
    return NextResponse.json({ success: true, status: "PENDING", orderId: order.id });
  } catch (error) {
    if (error.message.includes("valid Kenyan M-Pesa")) return NextResponse.json({ error: "Enter a valid Kenyan M-Pesa number" }, { status: 400 });
    return NextResponse.json({ error: error.message || "PayHero study material payment failed", ...(!error.paymentRejected && order ? { orderId: order.id } : {}) }, { status: error.paymentRejected ? 502 : 500 });
  }
}
