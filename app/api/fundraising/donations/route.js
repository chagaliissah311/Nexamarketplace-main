import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { startMpesaDonation } from "@/modules/fundraising";
import logger from "@/lib/logger";
import { isPaymentProviderEnabled } from "@/lib/paymentProviderAvailability";

export const dynamic = "force-dynamic";
const log = logger.child({ route: "/api/fundraising/donations" });

export async function POST(request) {
  if (!isPaymentProviderEnabled("MPESA")) return NextResponse.json({ error: "M-Pesa checkout is disabled. Use PayHero." }, { status: 410 });
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const rateLimit = await checkRateLimit(`fundraising-donation:${userId}`, 10, 60_000, { failClosed: true });
    if (!rateLimit.allowed) return NextResponse.json({ error: "Payment checkout is temporarily unavailable or rate-limited" }, { status: rateLimit.status || 429 });

    const idempotencyKey = request.headers.get("idempotency-key") || "";
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Donation details must be an object" }, { status: 400 });
    delete body.recurringDonationId;
    const result = await startMpesaDonation({ ...body, donorId: userId, idempotencyKey }, new URL(request.url).origin);
    const statusCode = result.donation.status === "pending" ? 202 : 200;
    return NextResponse.json({
      donationId: result.donation.id,
      status: result.donation.status,
      checkoutRequestId: result.checkoutRequestId,
      reused: result.reused,
    }, { status: statusCode });
  } catch (error) {
    if (error.name === "ZodError") return NextResponse.json({ error: "Invalid donation request" }, { status: 400 });
    if (error.message === "CAMPAIGN_NOT_AVAILABLE") return NextResponse.json({ error: "Campaign is not accepting donations" }, { status: 404 });
    if (error.message === "IDEMPOTENCY_KEY_REUSED") return NextResponse.json({ error: "Idempotency key was already used for a different donation" }, { status: 409 });
    if (error.message === "INVALID_MPESA_PHONE") return NextResponse.json({ error: "Enter a valid Kenyan M-Pesa number" }, { status: 400 });
    if (error.message === "SMS_PHONE_REQUIRED") return NextResponse.json({ error: "Enter a phone number to receive the SMS confirmation" }, { status: 400 });
    if (error.message === "DONATION_STATUS_CHANGED") return NextResponse.json({ error: "Donation is already being processed" }, { status: 409 });
    if (error.message === "DONATION_PAYMENT_REFERENCE_NOT_SAVED") {
      log.error({ err: error }, "Donation STK started but the provider reference could not be saved");
      return NextResponse.json({ error: "Payment started but needs support; do not retry" }, { status: 502 });
    }
    const errorCode = error?.code || error?.message?.match(/^[A-Z][A-Z0-9_]+$/)?.[0] || "MPESA_INITIATION_FAILED";
    log.error({ errorCode, donationId: error.donationId || undefined, paymentRejected: Boolean(error.paymentRejected) }, "Fundraising donation STK initiation failed");
    return NextResponse.json({ error: "Unable to start donation payment. Check the donation status before retrying.", ...(error.donationId ? { donationId: error.donationId } : {}) }, { status: error.paymentRejected ? 502 : 503 });
  }
}
