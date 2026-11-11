import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createPendingContributionOrder, saveContributionCheckout } from "@/modules/contributions/index.js";
import { isPaymentProviderEnabled } from "@/lib/paymentProviderAvailability";
import { initiateNexaPayStkPush, normalizeNexaPayPhone } from "@/lib/nexaPay";

export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!isPaymentProviderEnabled("NEXAPAY")) {
    return NextResponse.json({ error: "Nexus Pay checkout is temporarily unavailable." }, { status: 503 });
  }
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const limit = await checkRateLimit(`nexapay-contribution:${userId}`, 10, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    const { contributionId, phone } = await request.json();
    let normalizedPhone;
    try {
      normalizedPhone = normalizeNexaPayPhone(phone);
    } catch (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const order = await createPendingContributionOrder(contributionId, userId, "MPESA");
    const result = await initiateNexaPayStkPush({
      amount: Math.round(Number(order.amount)),
      phone: normalizedPhone,
      accountReference: `STUDY-${order.id}`,
      transactionDesc: "Study material payment",
    });
    await saveContributionCheckout(order.id, result.checkoutRequestId, normalizedPhone);
    return NextResponse.json({ success: true, checkoutRequestId: result.checkoutRequestId });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Nexus Pay checkout failed" }, { status: 502 });
  }
}
