import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getPaymentTestUser } from "@/lib/paymentTestAuth";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createPesapalCheckout } from "@/modules/payments";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/pesapal/checkout" });
export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    // Temporary sandbox fallback: explicit test key, account and expiry required.
    const body = await request.json();
    let clerkUserId = null;
    try {
      clerkUserId = (await auth()).userId;
    } catch {
      // In test mode Clerk auth may be unavailable; fall back below.
    }
    const userId = clerkUserId || getPaymentTestUser(request, body?.userId);
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`pesapal:${userId}:${ip}`, 10, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const paymentPhone = typeof body?.phone === "string" ? body.phone.trim() : "";
    const orderIds = Array.isArray(body?.orderIds)
      ? [...new Set(body.orderIds.filter((id) => typeof id === "string" && id.trim()).map((id) => id.trim()))]
      : [];
    if (orderIds.length === 0 || orderIds.length > 20) {
      return NextResponse.json({ error: "Provide between 1 and 20 order IDs" }, { status: 400 });
    }

    const origin = new URL(request.url).origin;
    const result = await createPesapalCheckout({ userId, orderIds, paymentPhone, origin });
    return NextResponse.json(result);
  } catch (error) {
    log.error({ err: error }, "Pesapal checkout initialization failed");
    return NextResponse.json({ error: error.message || "Pesapal checkout could not be started" }, { status: 500 });
  }
}
