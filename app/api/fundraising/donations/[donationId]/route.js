import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { getFundraisingDonationStatusForDonor } from "@/modules/fundraising";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { donationId } = await params;
  const rateLimit = await checkRateLimit(`fundraising-donation-status:${userId}:${donationId}`, 120, 60_000, { failClosed: true });
  if (!rateLimit.allowed) return NextResponse.json({ error: "Status service is temporarily unavailable or rate-limited" }, { status: rateLimit.status || 429 });

  const donation = await getFundraisingDonationStatusForDonor(donationId, userId);
  if (!donation) return NextResponse.json({ error: "Donation not found" }, { status: 404 });
  return NextResponse.json(donation, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
}