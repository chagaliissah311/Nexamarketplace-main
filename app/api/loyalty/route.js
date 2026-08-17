import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/loyalty" });
export const dynamic = "force-dynamic";

export async function GET(request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const points = await prisma.loyaltyPoint.upsert({
      where: { userId },
      update: {},
      create: { userId, balance: 0 },
    });

    const transactions = await prisma.loyaltyTransaction.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return NextResponse.json({ balance: points.balance, transactions });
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
    if (!type || !amount || !["EARN", "REDEEM"].includes(type)) {
      return NextResponse.json({ error: "Valid type (EARN/REDEEM) and amount required" }, { status: 400 });
    }

    const qty = Math.max(1, Math.floor(Number(amount)));
    const delta = type === "EARN" ? qty : -qty;

    const points = await prisma.loyaltyPoint.findUnique({ where: { userId }, select: { balance: true } });
    if (type === "REDEEM" && (!points || points.balance < qty)) {
      return NextResponse.json({ error: "Insufficient points" }, { status: 400 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.loyaltyTransaction.create({ data: { userId, type, amount: qty, reason } });
      return tx.loyaltyPoint.update({ where: { userId }, data: { balance: { increment: delta } } });
    });

    return NextResponse.json({ balance: updated.balance });
  } catch (error) {
    log.error({ err: error }, "Loyalty POST failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 400 });
  }
}