import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { cookies } from "next/headers";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createNexaPayCheckout } from "@/modules/payments";
import {
  authorizeGuestTicketOrders,
  GUEST_TICKET_ACCESS_COOKIE,
  hashGuestTicketAccessToken,
  isGuestTicketCheckoutEnabled,
} from "@/modules/orders";
import { isPaymentProviderEnabled } from "@/lib/paymentProviderAvailability";

export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!isPaymentProviderEnabled("NEXAPAY")) {
    return NextResponse.json({ error: "Nexus Pay checkout is temporarily unavailable." }, { status: 503 });
  }

  try {
    const { userId } = await auth();
    const body = await request.json();
    const orderIds = Array.isArray(body?.orderIds) ? body.orderIds : [];
    const phone = typeof body?.phone === "string" ? body.phone.trim() : "";
    let guestCheckoutId = null;
    let rateLimitKey = userId;
    if (!userId) {
      if (!isGuestTicketCheckoutEnabled()) return NextResponse.json({ error: "Guest ticket checkout is disabled" }, { status: 403 });
      const cookieStore = await cookies();
      const token = cookieStore.get(GUEST_TICKET_ACCESS_COOKIE)?.value;
      const guestCheckout = await authorizeGuestTicketOrders(token, orderIds);
      if (!guestCheckout) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      guestCheckoutId = guestCheckout.id;
      rateLimitKey = hashGuestTicketAccessToken(token).slice(0, 20);
    }

    const limit = await checkRateLimit(`nexapay:${rateLimitKey}`, 10, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    const origin = new URL(request.url).origin;
    const configuredSiteUrl = process.env.NEXT_PUBLIC_BASE_URL || process.env.NEXT_PUBLIC_SITE_URL;
    const result = await createNexaPayCheckout({
      userId,
      guestCheckoutId,
      orderIds,
      paymentPhone: phone,
      origin: guestCheckoutId && configuredSiteUrl ? new URL(configuredSiteUrl).origin : origin,
    });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error.message || "Nexus Pay checkout could not be started" },
      { status: error.status || 500 },
    );
  }
}
