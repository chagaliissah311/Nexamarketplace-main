import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";
import { getReferralSummary, referUser } from "@/modules/referrals/index.js";

const log = logger.child({ route: "/api/referral" });
export const dynamic = "force-dynamic";

export async function GET(request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    return NextResponse.json(await getReferralSummary(userId));
  } catch (error) {
    log.error({ err: error }, "Referral GET failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const rl = await checkRateLimit(`referral:${userId}`, 20, 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const { referredEmail } = await request.json();
    if (!referredEmail) {
      return NextResponse.json({ error: "referredEmail is required" }, { status: 400 });
    }

    const created = await referUser(userId, referredEmail);

    return NextResponse.json({ referral: created }, { status: 201 });
  } catch (error) {
    if (error.message === "USER_NOT_FOUND") return NextResponse.json({ error: "User not found. Ask them to create an account first." }, { status: 404 });
    if (error.message === "ALREADY_REFERRED") return NextResponse.json({ error: "This user already has a referrer" }, { status: 409 });
    if (error.message === "SELF_REFERRAL") return NextResponse.json({ error: "You cannot refer yourself" }, { status: 400 });
    log.warn({ err: error }, "Referral POST failed");
    return NextResponse.json({ error: "Invalid referral" }, { status: 400 });
  }
}
