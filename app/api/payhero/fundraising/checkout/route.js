import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { isPaymentProviderEnabled } from "@/lib/paymentProviderAvailability";
import { startPayHeroDonation } from "@/modules/fundraising";
import logger from "@/lib/logger";

export const dynamic = "force-dynamic";
const log = logger.child({ route: "/api/payhero/fundraising/checkout" });

export async function POST(request) {
  if (!isPaymentProviderEnabled("PAYHERO")) return NextResponse.json({ error: "PayHero is temporarily unavailable" }, { status: 503 });
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const rateLimit = await checkRateLimit(`payhero-fundraising:${userId}`, 10, 60_000, { failClosed: true });
    if (!rateLimit.allowed) return NextResponse.json({ error: "Payment checkout is temporarily unavailable or rate-limited" }, { status: rateLimit.status || 429 });

    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Donation details must be an object" }, { status: 400 });
    delete body.recurringDonationId;
    const idempotencyKey = request.headers.get("idempotency-key") || "";
    const result = await startPayHeroDonation({ ...body, donorId: userId, idempotencyKey }, new URL(request.url).origin);
    if (result.donation.status === "confirmed") return NextResponse.json({ donationId: result.donation.id, status: "confirmed", alreadyPaid: true });
    if (result.donation.status !== "pending") return NextResponse.json({ error: "Donation payment cannot be started again; do not create another charge", donationId: result.donation.id, status: result.donation.status }, { status: 409 });
    return NextResponse.json({ donationId: result.donation.id, status: result.donation.status, reused: result.reused }, { status: result.reused ? 200 : 202 });
  } catch (error) {
    if (error.name === "ZodError") return NextResponse.json({ error: "Invalid donation request" }, { status: 400 });
    if (error.message === "CAMPAIGN_NOT_AVAILABLE") return NextResponse.json({ error: "Campaign is not accepting donations" }, { status: 404 });
    if (error.message === "IDEMPOTENCY_KEY_REUSED") return NextResponse.json({ error: "Idempotency key was already used for a different donation" }, { status: 409 });
    if (error.message.includes("valid Kenyan M-Pesa")) return NextResponse.json({ error: "Enter a valid Kenyan M-Pesa number" }, { status: 400 });
    if (error.message === "DONATION_STATUS_CHANGED") return NextResponse.json({ error: "Donation is already being processed" }, { status: 409 });
    if (error.donationId) log.error({ donationId: error.donationId, paymentRejected: Boolean(error.paymentRejected) }, "PayHero fundraising checkout failed");
    else log.error({ err: error }, "PayHero fundraising checkout failed");
    return NextResponse.json({ error: "Unable to start donation payment. Check the donation status before retrying.", ...(error.donationId ? { donationId: error.donationId } : {}) }, { status: error.paymentRejected ? 502 : 503 });
  }
}
