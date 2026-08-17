import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { cancelOrderWithRefund } from "@/services/rental-booking.service";
import { notifyRentalBookingCancelled } from "@/services/notification.service";
import { createAuditLog } from "@/lib/auditLog";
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

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { store: { select: { userId: true, name: true } } },
    });

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (order.userId !== userId) {
      return NextResponse.json({ error: "You cannot cancel another user's order" }, { status: 403 });
    }

    const cancellableStatuses = ["BOOKING_REQUESTED", "VIEWING_SCHEDULED", "VIEWING_COMPLETED", "ORDER_PLACED"];
    if (!cancellableStatuses.includes(order.status)) {
      return NextResponse.json({ error: `Order cannot be cancelled from status: ${order.status}` }, { status: 400 });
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
