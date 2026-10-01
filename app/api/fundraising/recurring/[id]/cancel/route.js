import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { cancelMonthlyFundraisingDonation } from "@/modules/fundraising";

export const dynamic = "force-dynamic";

export async function POST(_request, { params }) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limit = await checkRateLimit(`fundraising-recurring-cancel:${userId}`, 30, 60_000, { failClosed: true });
  if (!limit.allowed) return NextResponse.json({ error: "Monthly plan service is temporarily unavailable or rate-limited" }, { status: limit.status || 429 });
  try {
    const { id } = await params;
    const plan = await cancelMonthlyFundraisingDonation(userId, id);
    return NextResponse.json(plan);
  } catch (error) {
    if (error.message === "RECURRING_PLAN_NOT_ACTIVE") return NextResponse.json({ error: "Active monthly plan not found" }, { status: 404 });
    return NextResponse.json({ error: "Monthly plan could not be cancelled" }, { status: 500 });
  }
}