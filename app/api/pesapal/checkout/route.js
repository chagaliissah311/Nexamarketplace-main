import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { getPesapalConfig, submitPesapalOrder } from "@/lib/pesapal";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/pesapal/checkout" });
export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`pesapal:${userId}:${ip}`, 10, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const body = await request.json();
    const paymentPhone = typeof body?.phone === "string" ? body.phone.trim() : "";
    const orderIds = Array.isArray(body?.orderIds)
      ? [...new Set(body.orderIds.filter((id) => typeof id === "string" && id.trim()).map((id) => id.trim()))]
      : [];
    if (orderIds.length === 0 || orderIds.length > 20) {
      return NextResponse.json({ error: "Provide between 1 and 20 order IDs" }, { status: 400 });
    }

    const orders = await prisma.order.findMany({
      where: { id: { in: orderIds }, userId, paymentMethod: "PESAPAL", isPaid: false },
      select: { id: true, total: true, status: true },
    });
    if (orders.length !== orderIds.length) {
      return NextResponse.json({ error: "One or more orders are not available for Pesapal payment" }, { status: 400 });
    }

    const amount = orders.reduce((sum, order) => sum + Number(order.total), 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Invalid payment amount" }, { status: 400 });
    }

    const { ipnId } = getPesapalConfig();
    const origin = new URL(request.url).origin;
    const callbackUrl = process.env.PESAPAL_CALLBACK_URL?.trim() || `${origin}/api/pesapal/callback`;
    const cancellationUrl = process.env.PESAPAL_CANCEL_URL?.trim() || `${origin}/cart?payment=cancelled`;
    const merchantReference = `NEXA-${orders[0].id}-${Date.now()}`;

    const result = await submitPesapalOrder({
      id: merchantReference,
      currency: process.env.PESAPAL_CURRENCY?.trim() || "KES",
      amount: Number(amount.toFixed(2)),
      description: `NexaAfriqa order ${orders[0].id}`,
      callback_url: callbackUrl,
      cancellation_url: cancellationUrl,
      notification_id: ipnId,
      billing_address: {
        email_address: (await prisma.user.findUnique({ where: { id: userId }, select: { email: true } }))?.email || "",
        phone_number: paymentPhone || undefined,
      },
    });

    if (!result.order_tracking_id || !result.redirect_url) {
      throw new Error("Pesapal did not return a payment redirect URL");
    }

    await prisma.order.updateMany({
      where: { id: { in: orderIds }, userId, isPaid: false },
      data: {
        pesapalTrackingId: String(result.order_tracking_id),
        pesapalMerchantReference: merchantReference,
        paymentRedirectUrl: String(result.redirect_url),
        paymentInitiatedAt: new Date(),
        paymentExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    return NextResponse.json({ redirectUrl: result.redirect_url, trackingId: result.order_tracking_id });
  } catch (error) {
    log.error({ err: error }, "Pesapal checkout initialization failed");
    return NextResponse.json({ error: error.message || "Pesapal checkout could not be started" }, { status: 500 });
  }
}
