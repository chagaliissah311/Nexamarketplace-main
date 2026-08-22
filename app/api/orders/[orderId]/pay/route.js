import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import { checkRateLimit } from "@/lib/redisRateLimiter";

export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const orderId = params?.orderId;
    const body = await request.json().catch(() => ({}));
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const requestedMethod = typeof body.paymentMethod === "string" ? body.paymentMethod.toUpperCase() : null;
    const limit = await checkRateLimit(`order-pay:${userId}`, 10, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const order = await prisma.order.findFirst({
      where: { id: orderId, userId },
      select: { id: true, total: true, isPaid: true, status: true, paymentMethod: true, paymentPhone: true, mpesaPhone: true, orderItems: { select: { product: { select: { category: true } } } } },
    });
    if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
    if (order.isPaid) return NextResponse.json({ error: "Order is already paid" }, { status: 400 });
    if (["CANCELLED", "REFUNDED", "COMPLETED"].includes(order.status)) {
      return NextResponse.json({ error: "Order is not available for payment" }, { status: 400 });
    }

    const paymentMethod = requestedMethod || order.paymentMethod;
    if (!["MPESA", "PESAPAL"].includes(paymentMethod)) {
      return NextResponse.json({ error: "Unsupported payment method" }, { status: 400 });
    }

    const paymentPhone = phone || order.paymentPhone || order.mpesaPhone || "";
    const paymentExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
    const isRental = order.orderItems.some((item) => item.product?.category === "KENYAN_RENTAL_HOUSES");
    await prisma.order.update({
      where: { id: order.id },
      data: {
        paymentMethod,
        paymentPhone: paymentPhone || undefined,
        mpesaPhone: paymentPhone || undefined,
        paymentInitiatedAt: new Date(),
        paymentExpiresAt,
        ...(order.status === "EXPIRED" ? { status: isRental ? "BOOKING_REQUESTED" : "ORDER_PLACED" } : {}),
      },
    });

    const origin = new URL(request.url).origin;
    if (paymentMethod === "PESAPAL") {
      const response = await fetch(`${origin}/api/pesapal/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: request.headers.get("cookie") || "" },
        body: JSON.stringify({ orderIds: [order.id], phone: paymentPhone }),
      });
      const result = await response.json();
      return NextResponse.json(result, { status: response.status });
    }

    const response = await fetch(`${origin}/api/stkpush`, {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: request.headers.get("cookie") || "" },
      body: JSON.stringify({ orderId: order.id, amount: Number(order.total), phone: paymentPhone }),
    });
    const result = await response.json();
    return NextResponse.json(result, { status: response.status });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Payment could not be started" }, { status: 500 });
  }
}