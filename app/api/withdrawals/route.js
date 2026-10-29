import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { findUserWithdrawals, createWithdrawal, normalizePayoutPhone } from "@/modules/payouts/index.js";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";
import { getCurrentAccessibleStore } from "@/modules/stores";

const log = logger.child({ route: "/api/withdrawals" });
const CACHE_TTL = 15;

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const activeStore = await getCurrentAccessibleStore(userId, request);
    if (activeStore && activeStore.userId !== userId) {
      return NextResponse.json({ error: "Only the store owner can access wallet and withdrawal controls" }, { status: 403 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`withdrawal:${userId}:${ip}`, 5, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } });
    }

    const { amount, phoneNumber, note } = await request.json();

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 99999999.99) {
      return NextResponse.json({ error: "Valid amount is required" }, { status: 400 });
    }
    if (!/^254\d{9}$/.test(normalizePayoutPhone(phoneNumber))) {
      return NextResponse.json({ error: "Valid Safaricom phone number is required" }, { status: 400 });
    }

    const withdrawal = await createWithdrawal(userId, parsedAmount, phoneNumber, note);
    log.info({ userId, withdrawalId: withdrawal.id, amount }, "Withdrawal created");
    return NextResponse.json({ withdrawal }, { status: 201 });
  } catch (error) {
    if (error.message === "INSUFFICIENT_BALANCE") return NextResponse.json({ error: "Insufficient balance" }, { status: 400 });
    if (error.message === "VENDOR_REQUIRED") return NextResponse.json({ error: "Only vendors can request withdrawals" }, { status: 403 });
    if (["Valid amount is required", "Valid Kenyan phone number is required"].includes(error.message)) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    log.error({ error: { message: error.message, stack: error.stack } }, "Withdrawal POST error");
    return NextResponse.json({ error: sanitizeErrorMessage(error) || "Internal Server Error" }, { status: 500 });
  }
}

export async function GET(request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const activeStore = await getCurrentAccessibleStore(userId, request);
    if (activeStore && activeStore.userId !== userId) {
      return NextResponse.json({ error: "Only the store owner can access wallet and withdrawal controls" }, { status: 403 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`withdrawals-list:${userId}:${ip}`, 30, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429 });

    const withdrawals = await findUserWithdrawals(userId);
    log.info({ userId, count: withdrawals.length }, "Withdrawals fetched");
    return NextResponse.json({ withdrawals }, { headers: { "Cache-Control": `private, max-age=${CACHE_TTL}` } });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Withdrawals GET error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
