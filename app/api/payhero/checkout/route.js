import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createPayHeroCheckout } from "@/modules/payments";
import logger from "@/lib/logger";
import { isPaymentProviderEnabled } from "@/lib/paymentProviders";

export const dynamic = "force-dynamic";
const log = logger.child({ route: "/api/payhero/checkout" });

export async function POST(request) {
  if (!isPaymentProviderEnabled("PAYHERO")) {
    return NextResponse.json({ error: "PayHero is temporarily unavailable. Please try again later." }, { status: 503 });
  }
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const limit = await checkRateLimit(`payhero:${userId}`, 10, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    const body = await request.json();
    const orderIds = Array.isArray(body?.orderIds) ? body.orderIds : [];
    const phone = typeof body?.phone === "string" ? body.phone.trim() : "";
    const result = await createPayHeroCheckout({ userId, orderIds, paymentPhone: phone, origin: new URL(request.url).origin });
    return NextResponse.json(result);
  } catch (error) {
    log.error({ err: error }, "PayHero checkout initialization failed");
    return NextResponse.json({ error: error.message || "PayHero checkout could not be started" }, { status: 500 });
  }
}