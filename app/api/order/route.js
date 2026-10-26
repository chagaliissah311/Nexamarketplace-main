import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createHash } from "node:crypto";
import { auth } from "@clerk/nextjs/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { placeOrder } from "@/modules/orders/index.js";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";
import { createAuditLog } from "@/modules/administration";
import { ensureAuthenticatedUser } from "@/lib/ensureAuthenticatedUser";
import { AMBASSADOR_REFERRAL_COOKIE } from "@/lib/ambassadorAttribution";

const log = logger.child({ route: "/api/order" });
const checkoutValidationMessages = new Set([
  "Invalid items",
  "No valid items",
  "Custom services must be booked through the service quote flow",
  "One or more products are unavailable or invalid",
  "Admin accounts cannot place orders. Use a buyer account.",
  "Product not found",
]);
const attributionInputSchema = z.object({
  ambassadorPromoCode: z.string().trim().max(32).optional(),
  referralTokenFallback: z.string().max(2048).optional(),
});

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
    message.startsWith("This coupon ") ||
    message === "AMBASSADOR_COUPON_STACKING_NOT_ALLOWED"
  );
}

export async function POST(request) {
  try {
    const { userId } = await auth();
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

    const body = await request.json();
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    const attributionInput = attributionInputSchema.safeParse({
      ambassadorPromoCode: body.ambassadorPromoCode,
      referralTokenFallback: body.referralTokenFallback,
    });
    if (!attributionInput.success) {
      return NextResponse.json({ error: "Invalid ambassador attribution data" }, { status: 400 });
    }
    let ambassadorPromoCode = attributionInput.data.ambassadorPromoCode;
    let ambassadorPromoIgnored = false;
    if (ambassadorPromoCode) {
      const ipHash = createHash("sha256").update(ip).digest("hex");
      const promoLimit = await checkRateLimit(`ambassador-promo-order:${userId}:${ipHash}`, 8, 60000, { failClosed: true });
      if (!promoLimit.allowed) {
        ambassadorPromoCode = undefined;
        ambassadorPromoIgnored = true;
        log.warn({ userId, status: promoLimit.status || 429 }, "Ambassador code omitted after rate limit");
      }
    }

    const { items, paymentMethod, paymentPhone, deliveryType, pickupLocation, eventLocation, eventDate, buyerNotes, shippingAddress, couponCode, checkoutRequestId, marketingSource, marketingMedium, marketingCampaign } = body;
    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'Invalid items' }, { status: 400 });
    }
    if (items.length > 20) {
      return NextResponse.json({ error: 'Too many items in a single order' }, { status: 400 });
    }

    const cookieStore = await cookies();
    const cookieReferralToken = cookieStore.get(AMBASSADOR_REFERRAL_COOKIE)?.value;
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
      ambassadorPromoCode,
      referralTokens: [cookieReferralToken, attributionInput.data.referralTokenFallback].filter(Boolean),
    });

    log.info({ userId, orderCount: orders.length }, "Order placed successfully");
    await createAuditLog({
      userId,
      entityType: "ORDER",
      entityId: orders.map((o) => o.id).join(","),
      action: "ORDER_CREATED",
      details: { orderCount: orders.length, paymentMethod: body.paymentMethod },
    });
    return NextResponse.json({ message: "Orders created successfully", orders, ambassadorPromoIgnored }, { status: 201 });
  } catch (error) {
    if (error.message === "AMBASSADOR_COUPON_STACKING_NOT_ALLOWED") {
      return NextResponse.json({ error: "Choose either the existing coupon or the ambassador discount; discounts cannot be combined." }, { status: 400 });
    }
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
