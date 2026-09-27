import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { getRecentServiceBookingPaymentResolutions, getServiceBookingPaymentReviews, resolveServiceBookingPayment } from "@/modules/service-bookings";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: admin.userId ? 403 : 401 });
  try {
    const limit = new URL(request.url).searchParams.get("limit");
    const result = await getServiceBookingPaymentReviews(limit);
    const resolutions = await getRecentServiceBookingPaymentResolutions(25);
    return NextResponse.json({ ...result, resolutions });
  } catch {
    return NextResponse.json({ error: "Unable to load service payment reviews" }, { status: 500 });
  }
}

export async function POST(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: admin.userId ? 403 : 401 });
  const rateLimit = await checkRateLimit(`admin-service-payment-review:${admin.userId}`, 20, 60_000);
  if (!rateLimit.allowed) return NextResponse.json({ error: "Too many review actions" }, { status: 429 });
  try {
    const body = await request.json();
    const result = await resolveServiceBookingPayment({ ...body, adminId: admin.userId });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    if (error.message === "PAYMENT_NOT_FOUND") return NextResponse.json({ error: "Payment review not found" }, { status: 404 });
    if (error.message === "PAYMENT_NOT_REVIEWABLE") return NextResponse.json({ error: "This payment is no longer awaiting review" }, { status: 409 });
    if (error.message === "PAYMENT_NOT_VERIFIED") return NextResponse.json({ error: "Payment is missing verified provider details" }, { status: 409 });
    if (error.message === "INSTALLMENT_HAS_OTHER_ACTIVE_PAYMENT") return NextResponse.json({ error: "Another payment attempt for this installment is processing, paid, or also under review. Refund or resolve the other attempt first." }, { status: 409 });
    if (error.message === "BOOKING_STATE_CHANGED") return NextResponse.json({ error: "Booking changed during resolution. Reload the queue." }, { status: 409 });
    if (["REVIEW_FIELDS_REQUIRED", "REFUND_REFERENCE_REQUIRED", "INVALID_REVIEW_ACTION"].includes(error.message)) {
      return NextResponse.json({ error: "Choose a valid resolution, enter a note, and provide a refund reference for refunds" }, { status: 400 });
    }
    return NextResponse.json({ error: "Unable to resolve service payment" }, { status: 500 });
  }
}