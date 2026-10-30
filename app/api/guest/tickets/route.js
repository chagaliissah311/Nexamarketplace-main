import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";
import {
  GUEST_TICKET_ACCESS_COOKIE,
  hashGuestTicketAccessToken,
  listGuestTicketAccess,
  queueOrderFulfillment,
} from "@/modules/orders";

export const dynamic = "force-dynamic";
const log = logger.child({ route: "/api/guest/tickets" });

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(GUEST_TICKET_ACCESS_COOKIE)?.value;
  const access = await listGuestTicketAccess(token);
  if (!access) return NextResponse.json({ error: "Private guest ticket access is invalid or expired" }, { status: 401 });

  const unfulfilledPaidOrderIds = access.orders
    .filter((order) => order.isPaid && order.status !== "REQUIRES_REVIEW" && order.tickets.length === 0)
    .map((order) => order.id);
  if (unfulfilledPaidOrderIds.length) {
    try {
      const limit = await checkRateLimit(
        `guest-ticket-fulfillment:${hashGuestTicketAccessToken(token)}`,
        1,
        30_000,
      );
      if (limit.allowed) await queueOrderFulfillment(unfulfilledPaidOrderIds);
    } catch (error) {
      log.error({ err: error }, "Failed to requeue paid guest ticket fulfillment");
    }
  }

  return NextResponse.json(access, { headers: { "Cache-Control": "no-store" } });
}
