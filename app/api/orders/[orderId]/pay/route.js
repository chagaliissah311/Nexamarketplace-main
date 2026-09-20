import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getPaymentTestUser } from "@/lib/paymentTestAuth";
import { prepareOrderPayment } from "@/modules/orders";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createPesapalCheckout } from "@/modules/payments";

export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  try {
    // Temporary sandbox fallback: explicit test key, account and expiry required.
    const { orderId } = await params;
    const body = await request.json().catch(() => ({}));
    let clerkUserId = null;
    try {
      clerkUserId = (await auth()).userId;
    } catch {
      // In test mode Clerk auth may be unavailable; fall back below.
    }
    const userId = clerkUserId || getPaymentTestUser(request, body?.userId);
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const requestedMethod = typeof body.paymentMethod === "string" ? body.paymentMethod.toUpperCase() : null;
    const limit = await checkRateLimit(`order-pay:${userId}`, 10, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    let prepared;
    try { prepared = await prepareOrderPayment(userId, orderId, { requestedMethod, phone }); }
    catch (error) {
      if (error.message === "ORDER_NOT_FOUND") return NextResponse.json({ error: "Order not found" }, { status: 404 });
      if (["ORDER_ALREADY_PAID", "ORDER_NOT_PAYABLE", "PAYMENT_METHOD_UNSUPPORTED"].includes(error.message)) {
        return NextResponse.json({ error: "Order is not available for this payment" }, { status: 400 });
      }
      throw error;
    }
    const result = await createPesapalCheckout({
      userId,
      orderIds: [prepared.orderId],
      paymentPhone: prepared.paymentPhone,
      origin: new URL(request.url).origin,
    });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: error.message || "Payment could not be started" }, { status: 500 });
  }
}
