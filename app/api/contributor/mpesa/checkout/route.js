import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createPendingContributionOrder, saveContributionCheckout } from "@/modules/contributions/index.js";
import { isPaymentProviderEnabled } from "@/lib/paymentProviderAvailability";
import { initiateMpesaStkPush, normalizeKenyanMpesaPhone } from "@/lib/mpesaStkPush";

export const dynamic = "force-dynamic";

function normalizePhone(phone) {
  return normalizeKenyanMpesaPhone(phone);
}

export async function POST(request) {
  if (!isPaymentProviderEnabled("MPESA")) {
    return NextResponse.json({ error: "M-Pesa checkout is disabled. Please use PayHero." }, { status: 503 });
  }
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const limit = await checkRateLimit(`mpesa-contribution:${userId}`, 10, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    const { contributionId, phone } = await request.json();
    let normalizedPhone;
    try { normalizedPhone = normalizePhone(phone); }
    catch { return NextResponse.json({ error: "Use phone format 2547XXXXXXXX" }, { status: 400 }); }

    const order = await createPendingContributionOrder(contributionId, userId, "MPESA");
    const result = await initiateMpesaStkPush({
      amountKes: Math.round(Number(order.amount)),
      phone: normalizedPhone,
      accountReference: `Study-${contributionId}`,
      transactionDesc: "Study material payment",
      callbackUrl: process.env.MPESA_CALLBACK_URL?.trim() || new URL("/api/mpesa-callback", request.url).toString(),
    });
    await saveContributionCheckout(order.id, result.checkoutRequestId, normalizedPhone);
    return NextResponse.json({ success: true, checkoutRequestId: result.checkoutRequestId });
  } catch (error) {
    return NextResponse.json({ error: error.message || "M-Pesa checkout failed" }, { status: 500 });
  }
}
