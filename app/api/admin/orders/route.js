import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { requireAdmin } from "@/lib/adminAuth";
import { findAdminOrders, findAdminServiceBookings, updateOrderStatus } from "@/modules/orders";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/admin/orders" });
const CACHE_TTL = 15;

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
    const cursor = searchParams.get("cursor");
    const take = Math.min(parseInt(searchParams.get("limit") || "50", 10), 100);

    const [ordersResult, bookingsResult] = await Promise.all([
      findAdminOrders({ cursor, take }),
      findAdminServiceBookings({ cursor, take }),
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
    const nextCursor = hasMore ? (combined[combined.length - 1]?.id || null) : null;

    log.info({ adminId: admin.userId, count: combined.length, hasMore });
    return NextResponse.json({ orders: combined, nextCursor, hasMore }, { headers: { "Cache-Control": `private, max-age=${CACHE_TTL}` } });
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
