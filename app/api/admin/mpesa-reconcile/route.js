import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import prisma from "@/lib/prisma";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createAuditLog } from "@/lib/auditLog";
import logger from "@/lib/logger";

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
    const limit = Math.min(parseInt(searchParams.get("limit") || "50", 10), 200);

    const where = {
      OR: [
        { status: "REQUIRES_REVIEW" },
        { status: "VIEWING_SCHEDULED", paymentExpiresAt: { lt: new Date() }, isPaid: false },
        { mpesaAmountMismatch: { not: null } },
      ],
      ...(status ? { status: status.toUpperCase() } : {}),
    };

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: limit,
        include: {
          user: { select: { id: true, name: true, email: true } },
          store: { select: { id: true, name: true, userId: true } },
          orderItems: { include: { product: { select: { name: true, type: true } } } },
          refunds: { orderBy: { createdAt: "desc" } },
        },
      }),
      prisma.order.count({ where }),
    ]);

    log.info({ adminId: admin.userId, count: orders.length }, "Admin reconciliation fetched");
    return NextResponse.json({ orders, total, limit });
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

    const allowedActions = ["MARK_PAID", "CANCEL", "REFUND", "FLAG"];
    if (!allowedActions.includes(action)) {
      return NextResponse.json({ error: `Invalid action. Allowed: ${allowedActions.join(", ")}` }, { status: 400 });
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { store: { select: { userId: true, name: true } }, refunds: true },
    });

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const updateData = { updatedAt: new Date() };
    let auditAction = `RECONCILE_${action}`;
    let auditDetails = { orderId, action, previousStatus: order.status };

    if (action === "MARK_PAID") {
      updateData.status = "CONFIRMED";
      updateData.isPaid = true;
      updateData.mpesaReceipt = receipt || order.mpesaReceipt;
      updateData.mpesaCallbackProcessedAt = new Date();
      updateData.generatedAt = new Date();
      updateData.mpesaAmountMismatch = null;
      auditDetails.newStatus = "CONFIRMED";
    } else if (action === "CANCEL") {
      updateData.status = "CANCELLED";
      auditDetails.newStatus = "CANCELLED";
    } else if (action === "REFUND") {
      updateData.status = "REFUNDED";
      auditDetails.newStatus = "REFUNDED";
      const existingPendingRefund = order.refunds.find((r) => r.status === "PENDING" || r.status === "PROCESSING");
      if (!existingPendingRefund) {
        await prisma.refund.create({
          data: {
            orderId,
            userId: order.userId,
            amount: order.total,
            reason: reason || "Admin reconciliation refund",
            status: "PENDING",
          },
        });
      }
    } else if (action === "FLAG") {
      updateData.status = "REQUIRES_REVIEW";
      auditDetails.newStatus = "REQUIRES_REVIEW";
    }

    const updatedOrder = await prisma.order.update({
      where: { id: orderId },
      data: updateData,
      include: { store: { select: { name: true } }, user: { select: { name: true, email: true } } },
    });

    await createAuditLog({
      userId: admin.userId,
      entityType: "ORDER",
      entityId: orderId,
      action: auditAction,
      details: auditDetails,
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
