import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/referral" });
export const dynamic = "force-dynamic";

export async function GET(request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const referrals = await prisma.referral.findMany({
      where: { referrerId: userId },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    const totalRewards = referrals.reduce((sum, r) => sum + Number(r.rewardAmount), 0);

    return NextResponse.json({
      referralCode: userId.slice(0, 8),
      totalReferrals: referrals.length,
      totalRewards: Math.round(totalRewards),
      referrals,
    });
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

    const referred = await prisma.user.findUnique({
      where: { email: String(referredEmail).toLowerCase().trim() },
      select: { id: true },
    });

    if (!referred) {
      return NextResponse.json({ error: "User not found. Ask them to create an account first." }, { status: 404 });
    }

    const existing = await prisma.referral.findFirst({
      where: { referrerId: userId, referredId: referred.id },
      select: { id: true },
    });

    if (existing) {
      return NextResponse.json({ error: "Already referred this user" }, { status: 409 });
    }

    const created = await prisma.referral.create({
      data: { referrerId: userId, referredId: referred.id, rewardAmount: 0, status: "PENDING" },
    });

    return NextResponse.json({ referral: created }, { status: 201 });
  } catch (error) {
    log.error({ err: error }, "Referral POST failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 400 });
  }
}