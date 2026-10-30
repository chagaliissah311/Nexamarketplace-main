import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";
import {
  GUEST_TICKET_ACCESS_COOKIE,
  fulfillPaidOrder,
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

  const unfulfilledPaidOrders = access.orders
    .filter((order) => order.isPaid && order.status !== "REQUIRES_REVIEW" && order.tickets.length === 0)
    .map((order) => order.id);
  const fulfilledOrderIds = [];
  try {
    for (const orderId of unfulfilledPaidOrders) {
      const tickets = await fulfillPaidOrder(orderId);
      if (tickets.length) fulfilledOrderIds.push(orderId);
    }
  } catch (error) {
    log.error({ err: error }, "Failed to fulfill paid guest tickets during access recovery");
    return NextResponse.json({ error: "Unable to prepare tickets right now. Please try again shortly." }, { status: 503 });
  }

  if (fulfilledOrderIds.length) {
    try {
      const limit = await checkRateLimit(
        `guest-ticket-fulfillment:${hashGuestTicketAccessToken(token)}`,
        1,
        30_000,
      );
      if (limit.allowed) await queueOrderFulfillment(fulfilledOrderIds);
    } catch (error) {
      log.error({ err: error }, "Failed to queue guest ticket email delivery");
    }
  }

  const updatedAccess = fulfilledOrderIds.length ? await listGuestTicketAccess(token) : access;
  return NextResponse.json(updatedAccess, { headers: { "Cache-Control": "no-store" } });
}
