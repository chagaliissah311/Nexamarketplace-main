import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { initiateServiceBookingPayment, refreshServiceBookingPayment } from "@/modules/service-bookings";

export async function POST(request, { params }) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const rateLimit = await checkRateLimit(`service-booking-payment:${userId}`, 5, 60_000);
  if (!rateLimit.allowed) return NextResponse.json({ error: "Too many payment attempts" }, { status: 429 });
  try {
    const body = await request.json();
    const { bookingId } = await params;
    if (body.action === "refresh") {
      return NextResponse.json({ results: await refreshServiceBookingPayment(userId, bookingId) });
    }
    const payment = await initiateServiceBookingPayment(userId, bookingId, body.type, body.phone, new URL(request.url).origin, body.provider);
    return NextResponse.json({ payment });
  } catch (error) {
    if (error.message === "BOOKING_NOT_FOUND") return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    if (error.message === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (["PAYMENT_NOT_DUE", "PAYMENT_ALREADY_COMPLETED", "PAYMENT_ALREADY_PROCESSING", "BOOKING_STATE_CHANGED"].includes(error.message)) {
      return NextResponse.json({ error: "This installment is not currently payable" }, { status: 409 });
    }
    if (["INVALID_INSTALLMENT", "INVALID_PAYMENT_AMOUNT", "INVALID_PAYMENT_PROVIDER"].includes(error.message)) return NextResponse.json({ error: "Invalid installment or payment provider" }, { status: 400 });
    return NextResponse.json({ error: error.message || "Unable to start payment" }, { status: 502 });
  }
}
