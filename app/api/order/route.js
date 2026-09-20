import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getPaymentTestUser } from "@/lib/paymentTestAuth";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { placeOrder } from "@/modules/orders/index.js";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";
import { createAuditLog } from "@/modules/administration";
import { ensureAuthenticatedUser } from "@/lib/ensureAuthenticatedUser";

const log = logger.child({ route: "/api/order" });
const checkoutValidationMessages = new Set([
  "Invalid items",
  "No valid items",
  "One or more products are unavailable or invalid",
  "Admin accounts cannot place orders. Use a buyer account.",
  "Product not found",
]);

export const dynamic = "force-dynamic";

function isCheckoutValidationError(error) {
  const message = error?.message || "";
  return (
    checkoutValidationMessages.has(message) ||
    message.startsWith("You cannot order your own products.") ||
    message.includes("missing storeId") ||
    message.includes("not configured for ticket sales") ||
    message.startsWith("Not enough tickets available") ||
    message.startsWith("Not enough ") ||
    message.startsWith("Ticket tier ") ||
    message.startsWith("Ticket sales ") ||
    message.startsWith("Payment method ") ||
    message.startsWith("Coupon ") ||
    message.startsWith("This coupon ")
  );
}

export async function POST(request) {
  try {
    // Temporary sandbox fallback: explicit test key, account and expiry required.
    const body = await request.json();
    let clerkUserId = null;
    try {
      clerkUserId = (await auth()).userId;
    } catch {
      // In test mode Clerk auth may be unavailable; fall back below.
    }
    const userId = clerkUserId || getPaymentTestUser(request, body?.userId);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Clerk can authenticate a buyer before the asynchronous user webhook has
    // populated our database. Orders reference the local User row, so make the
    // checkout resilient to that synchronization race.
    await ensureAuthenticatedUser(userId);

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`order:${userId}:${ip}`, 10, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } });
    }

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    const { items, paymentMethod, paymentPhone, deliveryType, pickupLocation, eventLocation, eventDate, buyerNotes, shippingAddress, couponCode, checkoutRequestId, marketingSource, marketingMedium, marketingCampaign } = body;
    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'Invalid items' }, { status: 400 });
    }
    if (items.length > 20) {
      return NextResponse.json({ error: 'Too many items in a single order' }, { status: 400 });
    }

    const orders = await placeOrder(userId, {
      items,
      paymentMethod,
      paymentPhone,
      deliveryType,
      pickupLocation,
      eventLocation,
      eventDate,
      buyerNotes,
      shippingAddress,
      couponCode,
      checkoutRequestId,
      marketingSource,
      marketingMedium,
      marketingCampaign,
    });

    log.info({ userId, orderCount: orders.length }, "Order placed successfully");
    await createAuditLog({
      userId,
      entityType: "ORDER",
      entityId: orders.map((o) => o.id).join(","),
      action: "ORDER_CREATED",
      details: { orderCount: orders.length, paymentMethod: body.paymentMethod },
    });
    return NextResponse.json({ message: "Orders created successfully", orders }, { status: 201 });
  } catch (error) {
    if (error.message === "COUPON_MEMBERSHIP_UNAVAILABLE") {
      return NextResponse.json({ error: "Member-only coupons are temporarily unavailable. Please use another coupon or continue without one." }, { status: 503 });
    }
    if (isCheckoutValidationError(error)) {
      log.warn({ error: { message: error.message } }, "Order validation failed");
      // isCheckoutValidationError is an explicit allowlist, so these messages
      // are safe and useful to return to the buyer without generic sanitizing.
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    log.error({ error: { message: error.message, stack: error.stack } }, "Order creation error");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}
