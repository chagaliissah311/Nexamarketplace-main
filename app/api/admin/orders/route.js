import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { requireAdmin } from "@/lib/adminAuth";
import { findAdminOrders, findAdminServiceBookings, updateOrderStatus } from "@/modules/orders";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/admin/orders" });
const TICKET_PRODUCT_TYPES = ["IN_PERSON_SESSION", "LIVE_STREAM_EVENT"];
const cursorSchema = z.object({
  orderCursor: z.string().nullable(),
  bookingCursor: z.string().nullable(),
  ordersDone: z.boolean(),
  bookingsDone: z.boolean(),
}).strict();

function decodeCursor(cursor) {
  if (!cursor) {
    return { orderCursor: null, bookingCursor: null, ordersDone: false, bookingsDone: false };
  }

  try {
    const parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    return cursorSchema.parse(parsed);
  } catch {
    return null;
  }
}

function encodeCursor(cursor) {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`admin-orders:${ip}`, 60, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } });
    }

    const { searchParams } = new URL(request.url);
    const cursor = decodeCursor(searchParams.get("cursor"));
    if (!cursor) return NextResponse.json({ error: "Invalid pagination cursor." }, { status: 400 });
    const take = Math.min(parseInt(searchParams.get("limit") || "50", 10), 100);
    const ticketOnly = searchParams.get("ticketOnly") === "true";
    const orderWhere = ticketOnly
      ? { orderItems: { some: { product: { type: { in: TICKET_PRODUCT_TYPES } } } } }
      : {};

    const [ordersResult, bookingsResult] = await Promise.all([
      cursor.ordersDone
        ? Promise.resolve({ orders: [], nextCursor: null, hasMore: false })
        : findAdminOrders({ cursor: cursor.orderCursor, take, where: orderWhere }),
      ticketOnly || cursor.bookingsDone
        ? Promise.resolve({ bookings: [], nextCursor: null, hasMore: false })
        : findAdminServiceBookings({ cursor: cursor.bookingCursor, take }),
    ]);

    const orders = ordersResult.orders.map(order => ({ ...order, kind: "order" }));
    const bookings = bookingsResult.bookings.map(booking => ({
      id: booking.id,
      kind: "service_booking",
      status: booking.status,
      createdAt: booking.createdAt,
      total: booking.payments?.filter(p => p.status === "COMPLETED").reduce((sum, p) => sum + Number(p.amount), 0) || 0,
      user: booking.buyer ? { name: booking.buyer.name, email: booking.buyer.email } : null,
      product: booking.product ? { name: booking.product.name, category: booking.product.category } : null,
      store: booking.store ? { name: booking.store.name } : null,
      payments: booking.payments,
    }));

    const combined = [...orders, ...bookings].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const hasMore = ordersResult.hasMore || bookingsResult.hasMore;
    const nextCursor = hasMore ? encodeCursor({
      orderCursor: ordersResult.hasMore ? ordersResult.nextCursor : null,
      bookingCursor: bookingsResult.hasMore ? bookingsResult.nextCursor : null,
      ordersDone: !ordersResult.hasMore,
      bookingsDone: !bookingsResult.hasMore,
    }) : null;

    log.info({ adminId: admin.userId, count: combined.length, hasMore });
    return NextResponse.json({ orders: combined, nextCursor, hasMore }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Admin orders error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`admin-orders-update:${ip}`, 30, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } });
    }

    const body = await request.json();
    const { orderId, status } = body;

    const updated = await updateOrderStatus(orderId, status);
    log.info({ adminId: admin.userId, orderId, newStatus: status }, "Order status updated");
    return NextResponse.json({ success: true, order: updated }, { status: 200 });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Admin orders PATCH error");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}
