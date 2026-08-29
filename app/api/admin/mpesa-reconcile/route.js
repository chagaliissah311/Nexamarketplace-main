import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createAuditLog } from "@/modules/administration";
import logger from "@/lib/logger";
import { listPaymentReconciliation, reconcilePaymentOrder, RECONCILIATION_ACTIONS } from "@/modules/payments";

const log = logger.child({ route: "/api/admin/mpesa-reconcile" });

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) {
      return NextResponse.json({ error: admin.reason }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const result = await listPaymentReconciliation({ status, limit: searchParams.get("limit") });

    log.info({ adminId: admin.userId, count: result.orders.length }, "Admin reconciliation fetched");
    return NextResponse.json(result);
  } catch (error) {
    log.error({ err: error }, "Admin reconciliation GET failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) {
      return NextResponse.json({ error: admin.reason }, { status: 401 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`admin-reconcile:${ip}`, 30, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429 });
    }

    const body = await request.json();
    const { orderId, action, receipt, reason } = body;

    if (!orderId || !action) {
      return NextResponse.json({ error: "orderId and action are required" }, { status: 400 });
    }

    if (!RECONCILIATION_ACTIONS.includes(action)) {
      return NextResponse.json({ error: `Invalid action. Allowed: ${RECONCILIATION_ACTIONS.join(", ")}` }, { status: 400 });
    }

    const result = await reconcilePaymentOrder({ orderId, action, receipt, reason });
    if (!result) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    const updatedOrder = result.order;

    await createAuditLog({
      userId: admin.userId,
      entityType: "ORDER",
      entityId: orderId,
      action: `RECONCILE_${action}`,
      details: { orderId, action, previousStatus: result.previousStatus, newStatus: updatedOrder.status },
      ipAddress: ip,
    });

    log.info({ adminId: admin.userId, orderId, action }, "Admin reconciliation action completed");

    return NextResponse.json({
      success: true,
      message: `Order ${action} completed`,
      order: updatedOrder,
    });
  } catch (error) {
    log.error({ err: error }, "Admin reconciliation POST failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
