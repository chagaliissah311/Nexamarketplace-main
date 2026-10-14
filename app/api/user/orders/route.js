import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { findOrdersForUser } from "@/modules/orders/index.js";
import { reconcilePendingMpesaOrdersForUser, reconcilePendingPayHeroOrdersForUser, reconcilePendingPesapalOrdersForUser } from "@/modules/payments/index.js";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/user/orders" });
const CACHE_TTL = 30;

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`user-orders:${userId}:${ip}`, 60, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } });
    }

    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const take = Math.min(parseInt(searchParams.get("limit") || "20", 10), 100);

    // Pesapal can redirect the browser before its IPN status has reached us.
    // Re-check only the user's few active tracking IDs before returning orders.
    await reconcilePendingPesapalOrdersForUser(userId);
    // Recover M-Pesa payments when Safaricom completed the STK request but the callback was delayed.
    await reconcilePendingMpesaOrdersForUser(userId);
    // PayHero's callback can be delayed or missed; verify active payments before returning order status.
    await reconcilePendingPayHeroOrdersForUser(userId);
    const result = await findOrdersForUser(userId, { cursor, take });

    log.info({ userId, count: result.orders.length, hasMore: result.hasMore });
    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
        "Vary": "Cookie",
      },
    });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "User orders error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
