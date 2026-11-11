import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createPesapalCheckout } from "@/modules/payments";
import logger from "@/lib/logger";
import { isPaymentProviderEnabled } from "@/lib/paymentProviderAvailability";

const log = logger.child({ route: "/api/pesapal/checkout" });
export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!isPaymentProviderEnabled("PESAPAL")) return NextResponse.json({ error: "Pesapal checkout is disabled. Use PayHero." }, { status: 410 });
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`pesapal:${userId}:${ip}`, 10, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const body = await request.json();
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
