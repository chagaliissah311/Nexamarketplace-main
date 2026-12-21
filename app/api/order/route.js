import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createHash } from "node:crypto";
import { auth } from "@clerk/nextjs/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import {
  createGuestTicketAccessToken,
  findGuestCheckoutByRequestId,
  GUEST_TICKET_ACCESS_COOKIE,
  GUEST_TICKET_ACCESS_TTL_SECONDS,
  hashGuestTicketAccessToken,
  isGuestTicketCheckoutEnabled,
  placeOrder,
} from "@/modules/orders/index.js";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";
import { createAuditLog } from "@/modules/administration";
import { ensureAuthenticatedUser } from "@/lib/ensureAuthenticatedUser";
import { AMBASSADOR_REFERRAL_COOKIE } from "@/lib/ambassadorAttribution";
import { CONTESTANT_REFERRAL_COOKIE } from "@/lib/contestantAttribution";
import { sendGuestTicketAccessEmail } from "@/lib/ticketEmail";

const log = logger.child({ route: "/api/order" });
const checkoutValidationMessages = new Set([
  "Invalid items",
  "No valid items",
  "Custom services must be booked through the service quote flow",
  "One or more products are unavailable or invalid",
  "Admin accounts cannot place orders. Use a buyer account.",
  "Product not found",
  "Guest checkout is only available for tickets and requires valid contact details",
  "Guest ticket quantity cannot exceed 10",
  "Guest ticket checkout only supports PayHero payments",
  "GROUP_BUNDLE_DISCOUNT_NOT_ALLOWED",
  "GROUP_BUNDLE_LIMIT_EXCEEDED",
  "INVALID_GROUP_BUNDLE_QUANTITY",
]);
const attributionInputSchema = z.object({
  ambassadorPromoCode: z.string().trim().max(32).optional(),
  referralTokenFallback: z.string().max(2048).optional(),
  contestantReferralTokenFallback: z.string().max(2048).optional(),
});
const guestContactSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(320),
  phone: z.string().trim().min(7).max(40),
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
    const body = await request.json();
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    if (!userId && !isGuestTicketCheckoutEnabled()) {
      return NextResponse.json({ error: "Guest ticket checkout is disabled" }, { status: 403 });
    }

    if (userId) {
      // Clerk can authenticate a buyer before the asynchronous user webhook has
      // populated our database. Orders reference the local User row, so make the
      // checkout resilient to that synchronization race.
      await ensureAuthenticatedUser(userId);
    }

    const ip = (request.headers.get("x-forwarded-for") || "global").split(",")[0].trim();
    const limit = await checkRateLimit(
      userId ? `order:${userId}:${ip}` : `guest-ticket-order:${ip}`,
      10,
      60000,
    );
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } });
    }

    const attributionInput = attributionInputSchema.safeParse({
      ambassadorPromoCode: body.ambassadorPromoCode,
      referralTokenFallback: body.referralTokenFallback,
      contestantReferralTokenFallback: body.contestantReferralTokenFallback,
    });
    if (!attributionInput.success) {
      return NextResponse.json({ error: "Invalid referral attribution data" }, { status: 400 });
    }
    let ambassadorPromoCode = attributionInput.data.ambassadorPromoCode;
    let ambassadorPromoIgnored = false;
    if (ambassadorPromoCode) {
      const ipHash = createHash("sha256").update(ip).digest("hex");
      const promoLimit = await checkRateLimit(`ambassador-promo-order:${userId || "guest"}:${ipHash}`, 8, 60000, { failClosed: true });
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
    const cookieContestantReferralToken = cookieStore.get(CONTESTANT_REFERRAL_COOKIE)?.value;
    let guestToken = null;
    let guestContact = null;
    if (!userId) {
      const parsedContact = guestContactSchema.safeParse(body.guestContact);
      if (!parsedContact.success || typeof checkoutRequestId !== "string" || !z.string().uuid().safeParse(checkoutRequestId).success) {
        return NextResponse.json({ error: "Provide valid attendee contact details and a checkout reference" }, { status: 400 });
      }
      guestContact = parsedContact.data;
      const existing = await findGuestCheckoutByRequestId(checkoutRequestId);
      if (existing) {
        guestToken = cookieStore.get(GUEST_TICKET_ACCESS_COOKIE)?.value || null;
        if (!guestToken || hashGuestTicketAccessToken(guestToken) !== existing.tokenHash || existing.expiresAt <= new Date()) {
          return NextResponse.json({ error: "This checkout has already been created. Use the private link sent to your email." }, { status: 409 });
        }
        guestContact = { ...guestContact, name: existing.name, email: existing.email };
      } else {
        guestToken = createGuestTicketAccessToken();
      }
    }

    const orders = await placeOrder(userId || null, {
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
      ambassadorPromoAttempted: Boolean(attributionInput.data.ambassadorPromoCode),
      referralTokens: [cookieReferralToken, attributionInput.data.referralTokenFallback].filter(Boolean),
      contestantReferralTokens: [cookieContestantReferralToken, attributionInput.data.contestantReferralTokenFallback].filter(Boolean),
      ...(!userId ? {
        guestCheckout: {
          requestId: checkoutRequestId,
          tokenHash: hashGuestTicketAccessToken(guestToken),
          contact: guestContact,
        },
      } : {}),
    });

    log.info({ userId, orderCount: orders.length }, "Order placed successfully");
    if (userId) {
      await createAuditLog({
        userId,
        entityType: "ORDER",
        entityId: orders.map((o) => o.id).join(","),
        action: "ORDER_CREATED",
        details: { orderCount: orders.length, paymentMethod: body.paymentMethod },
      });
    }

    let guestAccessEmailSent;
    if (!userId) {
      try {
        const origin = process.env.NEXT_PUBLIC_BASE_URL || process.env.NEXT_PUBLIC_SITE_URL || "https://nexaafriqa.com";
        const accessUrl = new URL("/guest/tickets", origin);
        accessUrl.hash = guestToken;
        const delivery = await sendGuestTicketAccessEmail({
          to: guestContact.email,
          attendeeName: guestContact.name,
          accessUrl: accessUrl.toString(),
        });
        guestAccessEmailSent = delivery.queued && delivery.provider !== "stub";
        if (!guestAccessEmailSent) {
          log.warn({ reason: delivery.reason || "email-provider-not-configured" }, "Guest ticket access email was not delivered");
        }
      } catch (error) {
        guestAccessEmailSent = false;
        log.error({ err: error }, "Guest ticket access email delivery failed");
      }
    }

    const response = NextResponse.json({
      message: "Orders created successfully",
      orders,
      ambassadorPromoIgnored,
      ...(guestAccessEmailSent === undefined ? {} : { guestAccessEmailSent }),
    }, { status: 201 });
    if (!userId) {
      response.cookies.set(GUEST_TICKET_ACCESS_COOKIE, guestToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: GUEST_TICKET_ACCESS_TTL_SECONDS,
      });
    }
    return response;
  } catch (error) {
    if (error.message === "Guest ticket checkout is disabled") {
      return NextResponse.json({ error: "Guest ticket checkout is disabled" }, { status: 403 });
    }
    if (error.message === "AMBASSADOR_COUPON_STACKING_NOT_ALLOWED") {
      return NextResponse.json({ error: "Choose either the existing coupon or the ambassador discount; discounts cannot be combined." }, { status: 400 });
    }
    if (error.message === "GROUP_BUNDLE_DISCOUNT_NOT_ALLOWED") {
      return NextResponse.json({ error: "Discounts can’t be applied to group bundles." }, { status: 400 });
    }
    if (error.message === "GROUP_BUNDLE_LIMIT_EXCEEDED" || error.message === "INVALID_GROUP_BUNDLE_QUANTITY") {
      return NextResponse.json({ error: "Choose between 1 and 5 group bundles for this ticket tier." }, { status: 400 });
    }
    if (error.message === "COUPON_MEMBERSHIP_UNAVAILABLE") {
      return NextResponse.json({ error: "Member-only coupons are temporarily unavailable. Please use another coupon or continue without one." }, { status: 503 });
    }
    if (error.message === "GUEST_CHECKOUT_REPLAY_FORBIDDEN") {
      return NextResponse.json({ error: "This checkout has already been created. Use the private link sent to your email." }, { status: 409 });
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
