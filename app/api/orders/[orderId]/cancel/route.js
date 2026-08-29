import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { cancelOrderWithRefund } from "@/modules/bookings/index.js";
import { authorizeOrderCancellation } from "@/modules/orders/index.js";
import { notifyRentalBookingCancelled } from "@/modules/notifications";
import { createAuditLog } from "@/modules/administration";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/orders/[orderId]/cancel" });

export const dynamic = "force-dynamic";

export async function DELETE(request, { params }) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orderId = params?.orderId;
    if (!orderId || typeof orderId !== "string") {
      return NextResponse.json({ error: "orderId is required" }, { status: 400 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`order-cancel:${userId}:${ip}`, 10, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429, headers: { "Retry-After": String(Math.ceil((limit.resetAt - Date.now()) / 1000)) } });
    }

    let order;
    try { order = await authorizeOrderCancellation(userId, orderId); }
    catch (error) {
      if (error.message === "ORDER_NOT_FOUND") return NextResponse.json({ error: "Order not found" }, { status: 404 });
      if (error.message === "ORDER_FORBIDDEN") return NextResponse.json({ error: "You cannot cancel another user's order" }, { status: 403 });
      if (error.message === "ORDER_NOT_CANCELLABLE") return NextResponse.json({ error: "Order cannot be cancelled from its current status" }, { status: 400 });
      throw error;
    }

    const body = await request.json().catch(() => ({}));
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "Buyer cancelled";

    const updatedOrder = await cancelOrderWithRefund(orderId, reason);

    await notifyRentalBookingCancelled(orderId, userId, order.storeId, userId, reason);

    await createAuditLog({
      userId,
      entityType: "ORDER",
      entityId: orderId,
      action: "ORDER_CANCELLED_BY_BUYER",
      ipAddress: ip,
      details: {
        previousStatus: order.status,
        reason,
        refundCreated: updatedOrder.isPaid,
        storeId: order.storeId,
      },
    });

    log.info({ userId, orderId, previousStatus: order.status }, "Order cancelled by buyer");

    return NextResponse.json({
      success: true,
      message: "Booking cancelled successfully",
      orderId,
      status: updatedOrder.status,
      refundInitiated: updatedOrder.isPaid,
    });
  } catch (error) {
    log.error({ err: error }, "Buyer order cancellation failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}
