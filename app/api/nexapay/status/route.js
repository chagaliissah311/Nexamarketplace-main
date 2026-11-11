import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { cookies } from "next/headers";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { hashGuestTicketAccessToken, GUEST_TICKET_ACCESS_COOKIE } from "@/modules/orders";
import { reconcileNexaPayPaymentStatus } from "@/modules/payments";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { userId } = await auth();
    const cookieStore = await cookies();
    const guestAccessToken = cookieStore.get(GUEST_TICKET_ACCESS_COOKIE)?.value || "";
    const rateLimitKey = userId || (guestAccessToken ? hashGuestTicketAccessToken(guestAccessToken).slice(0, 20) : "anonymous");
    const limit = await checkRateLimit(`nexapay-status:${rateLimitKey}`, 20, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many status checks" }, { status: 429 });

    const checkoutRequestId = new URL(request.url).searchParams.get("checkoutRequestId");
    const result = await reconcileNexaPayPaymentStatus({ checkoutRequestId, userId, guestAccessToken });
    return NextResponse.json(result);
  } catch (error) {
    const status = error.status || 500;
    const message = status === 404
      ? "Payment not found"
      : status === 400
        ? "A checkout request ID is required"
        : status === 502
          ? "Unable to verify payment status with Nexus Pay"
          : "Unable to check payment status";
    return NextResponse.json({ error: message }, { status });
  }
}
