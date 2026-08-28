import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { requestPayout } from "@/modules/contributions/index.js";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/contributor/payouts" });

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`admin-contrib-payout:${ip}`, 20, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const body = await request.json();
    const { userId, amount } = body;

    if (!userId || !amount || amount <= 0) {
      return NextResponse.json({ error: "Valid userId and amount are required" }, { status: 400 });
    }

    const payout = await requestPayout(userId, amount);
    log.info({ userId, payoutId: payout.id, amount, adminId: admin.userId }, "Contributor payout requested by admin");

    return NextResponse.json({ payout }, { status: 201 });
  } catch (error) {
    log.error({ err: error }, "Contributor payout failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}
