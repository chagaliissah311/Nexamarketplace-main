import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createMonthlyFundraisingDonation } from "@/modules/fundraising";
import { isPaymentProviderEnabled } from "@/lib/paymentProviderAvailability";

export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!isPaymentProviderEnabled("MPESA")) return NextResponse.json({ error: "Recurring M-Pesa donations are disabled. Use PayHero for one-time donations." }, { status: 410 });
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const rateLimit = await checkRateLimit(`fundraising-recurring-create:${userId}`, 5, 60_000, { failClosed: true });
    if (!rateLimit.allowed) return NextResponse.json({ error: "Monthly donation service is temporarily unavailable or rate-limited" }, { status: rateLimit.status || 429 });

    const input = await request.json();
    const result = await createMonthlyFundraisingDonation(userId, input, new URL(request.url).origin);
    return NextResponse.json({
      recurringDonationId: result.recurringDonationId,
      donationId: result.donation.id,
      status: result.donation.status,
      message: "A new M-Pesa prompt will require your approval each month.",
    }, { status: 202 });
  } catch (error) {
    if (error.name === "ZodError") return NextResponse.json({ error: "Invalid recurring donation details" }, { status: 400 });
    if (error.message === "CAMPAIGN_NOT_AVAILABLE") return NextResponse.json({ error: "Campaign is not accepting donations" }, { status: 404 });
    return NextResponse.json({
      error: error.message || "Monthly donation could not be started",
      ...(error.recurringDonationId ? { recurringDonationId: error.recurringDonationId } : {}),
      ...(error.donationId ? { donationId: error.donationId } : {}),
    }, { status: 503 });
  }
}
