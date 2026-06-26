import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createViewingBooking, attachCheckoutRequestId, cancelOrder } from "@/services/rental-booking.service";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/store/rentals/book" });

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`rental-book:${userId}:${ip}`, 10, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429 });

    const body = await request.json();
    const { rentalId, phone } = body;

    if (!rentalId || !phone) return NextResponse.json({ error: "rentalId and phone are required" }, { status: 400 });

    const { order, viewingFee } = await createViewingBooking(userId, rentalId, phone);

    const stkUrl = new URL("/api/stkpush", request.url);
    const stkRes = await fetch(stkUrl.toString(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // Internal service secret to authenticate server-to-server calls
        "x-service-secret": process.env.INTERNAL_SERVICE_SECRET || "",
        // Forward the authenticated user id so the STK endpoint can validate orders
        "x-user-id": userId,
      },
      body: JSON.stringify({ amount: viewingFee, phone, orderId: order.id }),
    });

    const stkData = await stkRes.json();

    if (!stkRes.ok || !stkData.success) {
      await cancelOrder(order.id);
      log.warn({ userId, rentalId, stkError: stkData.error }, "STK push failed, booking cancelled");
      return NextResponse.json({ error: stkData.error || "Payment initiation failed" }, { status: 400 });
    }

    if (stkData.data?.CheckoutRequestID) {
      await attachCheckoutRequestId(order.id, stkData.data.CheckoutRequestID);
    }

    log.info({ userId, rentalId, orderId: order.id }, "Viewing booking created");
    return NextResponse.json({ message: "Viewing booking created", order, stk: stkData });
  } catch (error) {
    if (error.message === "Rental not found") return NextResponse.json({ error: error.message }, { status: 404 });
    if (error.message.includes("not available")) return NextResponse.json({ error: error.message }, { status: 400 });
    if (error.message.includes("your own property")) return NextResponse.json({ error: error.message }, { status: 403 });
    log.error({ error: { message: error.message, stack: error.stack } }, "Rental booking error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
