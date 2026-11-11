import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { prepareOrderPayment } from "@/modules/orders";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createPayHeroCheckout, createPesapalCheckout } from "@/modules/payments";

export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { orderId } = await params;
    const body = await request.json().catch(() => ({}));
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const requestedMethod = typeof body.paymentMethod === "string" ? body.paymentMethod.trim().toUpperCase() : null;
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
    const checkout = {
      userId,
      orderIds: [prepared.orderId],
      paymentPhone: prepared.paymentPhone,
      origin: new URL(request.url).origin,
    };
    if (!["PAYHERO", "PESAPAL"].includes(prepared.paymentMethod)) {
      return NextResponse.json({ error: "Unsupported payment method" }, { status: 400 });
    }
    const result = prepared.paymentMethod === "PAYHERO"
      ? await createPayHeroCheckout(checkout)
      : await createPesapalCheckout(checkout);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error.message || "Payment could not be started" },
      { status: error.status || 500 },
    );
  }
}
