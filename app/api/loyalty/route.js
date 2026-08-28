import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";
import { getLoyaltyAccount, redeemPoints } from "@/modules/loyalty/index.js";

const log = logger.child({ route: "/api/loyalty" });
export const dynamic = "force-dynamic";

export async function GET(request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    return NextResponse.json(await getLoyaltyAccount(userId));
  } catch (error) {
    log.error({ err: error }, "Loyalty GET failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const rl = await checkRateLimit(`loyalty:${userId}`, 20, 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const { type, amount, reason } = await request.json();
    if (type !== "REDEEM") return NextResponse.json({ error: "Only point redemption is allowed from this endpoint" }, { status: 403 });
    const updated = await redeemPoints(userId, amount, reason);

    return NextResponse.json({ balance: updated.balance });
  } catch (error) {
    if (error.message === "INSUFFICIENT_POINTS") return NextResponse.json({ error: "Insufficient points" }, { status: 400 });
    log.warn({ err: error }, "Loyalty POST failed");
    return NextResponse.json({ error: "Invalid redemption" }, { status: 400 });
  }
}
