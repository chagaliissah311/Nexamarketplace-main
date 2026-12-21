// Checkout application service. Consumers import through modules/orders/index.js.
import { randomUUID } from "node:crypto";
import prisma from "@/lib/prisma";
import { createPurchaseEntitlements } from "@/modules/entertainment/index.js";
import { isPaymentProviderEnabled } from "@/lib/paymentProviderAvailability";
import { resolveAmbassadorAttribution } from "@/modules/ambassadors/index.js";
import { resolveContestantAttribution } from "@/modules/contestants";
import { aggregateGroupBundleLines, GROUP_BUNDLE_ISSUED_PASSES } from "./group-bundle.js";
import {
  findGuestCheckoutByRequestId,
  getGuestTicketAccessExpiry,
  isGuestTicketCheckoutEnabled,
} from "./guest-checkout.service.js";

const EVENT_TICKET_COMMISSION_RATE = 10;

function isValidItem(item) {
  if (!item || typeof item !== "object") return false;
  const { productId, quantity } = item;
  if (typeof productId !== "string" || !productId.trim()) return false;
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty <= 0 || qty > 100) return false;
  return true;
}

export async function placeOrder(userId, { items, paymentMethod, paymentPhone, deliveryType, pickupLocation, eventLocation, eventDate, buyerNotes, shippingAddress, couponCode, checkoutRequestId, marketingSource, marketingMedium, marketingCampaign, ambassadorPromoCode, referralTokens = [], contestantReferralTokens = [], guestCheckout = null }) {
  const requestedPaymentMethod = String(paymentMethod || "").trim().toUpperCase();
  const selectedPaymentMethod = requestedPaymentMethod;
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Invalid items");
  }

  if (!userId && (!guestCheckout || !isGuestTicketCheckoutEnabled())) {
    throw new Error("Guest ticket checkout is disabled");
  }
  if (!isPaymentProviderEnabled(selectedPaymentMethod)) {
    throw new Error(`Payment method ${requestedPaymentMethod || "UNKNOWN"} is not supported`);
  }

  const sanitizedItems = items
    .map((item) => ({
      productId: String(item.productId).trim(),
      quantity: Number(item.quantity),
      ticketTierId: item.ticketTierId ? String(item.ticketTierId).trim() : null,
      attendeeData: item.attendeeData && typeof item.attendeeData === "object" ? item.attendeeData : null,
    }))
    .filter(isValidItem);

  if (sanitizedItems.length === 0) {
    throw new Error("No valid items");
  }

  if (!userId) {
    const existing = await findGuestCheckoutByRequestId(guestCheckout.requestId);
    if (existing) {
      if (existing.tokenHash !== guestCheckout.tokenHash || existing.expiresAt <= new Date()) {
        throw new Error("GUEST_CHECKOUT_REPLAY_FORBIDDEN");
      }
      const previousOrders = await prisma.order.findMany({
        where: { guestCheckoutId: existing.id },
        include: { orderItems: true },
        orderBy: { createdAt: "asc" },
      });
      if (previousOrders.length) return previousOrders;
      throw new Error("GUEST_CHECKOUT_REPLAY_FORBIDDEN");
    }
  }

  const productIds = [...new Set(sanitizedItems.map((item) => item.productId))];

  let coupon = null;
  if (couponCode) {
    coupon = await prisma.coupon.findUnique({ where: { code: String(couponCode).trim().toUpperCase() } });
    if (!coupon || new Date(coupon.expiresAt) <= new Date()) throw new Error("Coupon is invalid or expired");
    if (!userId && coupon.forNewUser) throw new Error("This coupon is for new users only");
    if (coupon.forNewUser && await prisma.order.findFirst({ where: { userId }, select: { id: true } })) throw new Error("This coupon is for new users only");
    const discount = Number(coupon.discount);
    if (!Number.isFinite(discount) || discount <= 0 || discount > 100) throw new Error("Coupon discount is invalid");
  }

  const [products, checkingUser] = await Promise.all([
    prisma.product.findMany({
      where: { id: { in: productIds }, isAvailable: true },
      select: {
        id: true,
        price: true,
        type: true,
        isCustomService: true,
        maxCapacity: true,
        name: true,
        storeId: true,
        ticketsSold: true,
        event: {
          select: {
            id: true,
            status: true,
            ticketingEnabled: true,
            ambassadorDiscountRate: true,
            startsAt: true,
            ticketTiers: true,
          },
        },
      },
    }),
    userId
      ? prisma.user.findUnique({ where: { id: userId }, select: { role: true, email: true, phoneNumber: true } })
      : Promise.resolve(null),
  ]);

  if (products.length !== productIds.length) {
    throw new Error("One or more products are unavailable or invalid");
  }
  if (products.some((product) => product.isCustomService)) {
    throw new Error("Custom services must be booked through the service quote flow");
  }
  if (coupon?.storeId && products.some((product) => product.storeId !== coupon.storeId)) throw new Error("Coupon does not apply to every item in this checkout");
  if (coupon?.eventId && products.some((product) => product.event?.id !== coupon.eventId)) throw new Error("Coupon does not apply to this event");

  if (checkingUser?.role === "ADMIN") {
    throw new Error("Admin accounts cannot place orders. Use a buyer account.");
  }

  if (!userId) {
    const guestContact = guestCheckout.contact;
    if (sanitizedItems.reduce((sum, item) => sum + item.quantity, 0) > 10) {
      throw new Error("Guest ticket quantity cannot exceed 10");
    }
    if (
      products.some((product) => !product.event || !["IN_PERSON_SESSION", "LIVE_STREAM_EVENT"].includes(product.type)) ||
      sanitizedItems.some((item) => !item.ticketTierId) ||
      sanitizedItems.some((item) => !item.attendeeData ||
        !String(item.attendeeData.name || "").trim() ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(item.attendeeData.email || ""))) ||
      !guestContact ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestContact.email || "") ||
      !String(guestContact.name || "").trim() ||
      !String(guestContact.phone || "").trim()
    ) {
      throw new Error("Guest checkout is only available for tickets and requires valid contact details");
    }
  }

  const storeIds = [...new Set(products.map((p) => p.storeId))];
  const storeOwners = await prisma.store.findMany({
    where: { id: { in: storeIds } },
    select: { id: true, userId: true, user: { select: { email: true, phoneNumber: true } } },
  });
  const storeOwnerMap = Object.fromEntries(storeOwners.map((s) => [s.id, s]));

  const validatedLines = [];
  for (const item of sanitizedItems) {
    const product = products.find((p) => p.id === item.productId);
    if (!product) throw new Error("Product not found");

    const storeOwner = storeOwnerMap[product.storeId];
    if (storeOwner?.userId === userId || (!userId &&
      storeOwner?.user?.email?.toLowerCase() === guestCheckout.contact.email.toLowerCase() &&
      storeOwner?.user?.phoneNumber === guestCheckout.contact.phone
    )) {
      throw new Error("You cannot order your own products.");
    }

    if (!product.storeId) {
      throw new Error(`Product "${product.name}" is missing storeId and cannot be ordered.`);
    }

    let unitPrice = Number(product.price) || 0;
    let tier = null;
    if (product.event?.ticketingEnabled) {
      if (!item.ticketTierId) {
        throw new Error(`Ticket tier is required for "${product.name}"`);
      }
      const attendee = item.attendeeData;
      if (
        !attendee ||
        !String(attendee.name || "").trim() ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(attendee.email || "").trim()) ||
        String(attendee.phone || "").trim().length < 7 ||
        String(attendee.phone || "").trim().length > 40
      ) {
        throw new Error(`Ticket tier attendee details are invalid for "${product.name}"`);
      }
    }
    if (item.ticketTierId) {
      tier = product.event?.ticketTiers?.find((candidate) => candidate.id === item.ticketTierId && candidate.isActive);
      if (!tier || (tier.eventId && tier.eventId !== product.event?.id)) throw new Error(`Ticket tier is unavailable for "${product.name}"`);
      const now = new Date();
      if (tier.saleStartsAt && new Date(tier.saleStartsAt) > now) throw new Error(`Ticket sales have not started for "${tier.name}"`);
      if (tier.saleEndsAt && new Date(tier.saleEndsAt) <= now) throw new Error(`Ticket sales have ended for "${tier.name}"`);
      unitPrice = Number(tier.price);
    }
    const isGroupBundle = Boolean(tier?.isGroupBundle);
    if (isGroupBundle && coupon) {
      throw new Error("GROUP_BUNDLE_DISCOUNT_NOT_ALLOWED");
    }
    if (!isGroupBundle && tier) {
      const remaining = tier.capacity == null ? Number.MAX_SAFE_INTEGER : Number(tier.capacity) - Number(tier.soldCount || 0);
      if (remaining < item.quantity) throw new Error(`Not enough ${tier.name} tickets available. Only ${Math.max(remaining, 0)} left.`);
    }
    validatedLines.push({
      eventId: product.event?.id || "",
      ticketTierId: item.ticketTierId || "",
      isGroupBundle,
      item,
      product,
      unitPrice,
    });
  }

  const aggregatedLines = aggregateGroupBundleLines(validatedLines);
  const itemsByStore = {};
  for (const entry of aggregatedLines) {
    const { item, product } = entry;
    if (entry.isGroupBundle) {
      const tier = product.event?.ticketTiers?.find((candidate) => candidate.id === item.ticketTierId);
      const remaining = tier?.capacity == null ? Number.MAX_SAFE_INTEGER : Number(tier.capacity) - Number(tier.soldCount || 0);
      if (remaining < entry.issuedQuantity) {
        throw new Error(`Not enough ${tier?.name || "group bundle"} admissions available. Only ${Math.max(remaining, 0)} left.`);
      }
      entry.bundleGroupIds = Array.from({ length: entry.bundleCount }, () => randomUUID());
    } else {
      entry.issuedQuantity = item.quantity;
      entry.bundleGroupIds = [];
    }
    if (!itemsByStore[product.storeId]) {
      itemsByStore[product.storeId] = [];
    }
    itemsByStore[product.storeId].push(entry);
  }

  const buyer = {
    userId,
    email: checkingUser?.email || guestCheckout?.contact?.email,
    phoneNumber: checkingUser?.phoneNumber || guestCheckout?.contact?.phone,
    paymentPhone,
    attendeeEmails: sanitizedItems.map((item) => item.attendeeData?.email),
    attendeePhones: sanitizedItems.map((item) => item.attendeeData?.phone),
  };
  const eventProducts = new Map();
  for (const storeGroup of Object.values(itemsByStore)) {
    for (const entry of storeGroup) {
      if (entry.product.event) eventProducts.set(entry.product.event.id, entry.product.event);
    }
  }
  const attributionByEvent = new Map();
  const contestantAttributionByEvent = new Map();
  for (const [eventId, event] of eventProducts) {
    if (event.status !== "PUBLISHED" || !event.ticketingEnabled) continue;
    const contestantAttribution = await resolveContestantAttribution({
      eventId,
      referralTokens: contestantReferralTokens,
    });
    if (contestantAttribution) {
      contestantAttributionByEvent.set(eventId, contestantAttribution);
    }
    const attribution = await resolveAmbassadorAttribution({
      eventId,
      promoCode: ambassadorPromoCode,
      referralTokens,
      buyer,
      discountPercent: Number(event.ambassadorDiscountRate),
    });
    if (attribution) attributionByEvent.set(eventId, attribution);
  }

  if (coupon && [...attributionByEvent.values()].some((value) =>
    value.source === "PROMO_CODE" && value.discountPercent > 0
  )) {
    throw new Error("AMBASSADOR_COUPON_STACKING_NOT_ALLOWED");
  }

  const orderGroups = [];
  for (const [storeId, storeGroup] of Object.entries(itemsByStore)) {
    const eventLines = storeGroup.filter(({ product }) => product.event);
    const otherLines = storeGroup.filter(({ product }) => !product.event);
    const shouldSplitEventOrders = eventLines.length > 1 || (eventLines.length > 0 && otherLines.length > 0);

    if (!shouldSplitEventOrders) {
      const eventId = eventLines[0]?.product.event?.id;
      orderGroups.push({
        storeId,
        lines: storeGroup,
        attribution: eventId ? attributionByEvent.get(eventId) || null : null,
        contestantAttribution: eventId ? contestantAttributionByEvent.get(eventId) || null : null,
      });
      continue;
    }

    for (const line of eventLines) {
      orderGroups.push({
        storeId,
        lines: [line],
        attribution: attributionByEvent.get(line.product.event.id) || null,
        contestantAttribution: contestantAttributionByEvent.get(line.product.event.id) || null,
      });
    }
    if (otherLines.length) orderGroups.push({ storeId, lines: otherLines, attribution: null, contestantAttribution: null });
  }

  const transactionActions = [];
  
  // ⏱️ PAYMENT TTL: 15 minutes for pending gateway payments
  const paymentTTL = 15 * 60 * 1000; // 15 minutes in milliseconds
  const now = new Date();
  const paymentExpiresAt = new Date(now.getTime() + paymentTTL);
  const grandTotal = orderGroups.flatMap(({ lines }) => lines).reduce((sum, { item, unitPrice }) => sum + unitPrice * item.quantity, 0);
  const guestCheckoutId = userId ? null : randomUUID();

  if (!userId) {
    const latestEventStart = products
      .map((product) => product.event?.startsAt)
      .filter(Boolean)
      .reduce((latest, startsAt) => new Date(startsAt) > latest ? new Date(startsAt) : latest, new Date(0));
    transactionActions.push(prisma.guestCheckout.create({
      data: {
        id: guestCheckoutId,
        requestId: guestCheckout.requestId,
        tokenHash: guestCheckout.tokenHash,
        name: String(guestCheckout.contact.name).trim().slice(0, 120),
        email: String(guestCheckout.contact.email).trim().toLowerCase(),
        phone: String(guestCheckout.contact.phone).trim().slice(0, 40),
        expiresAt: getGuestTicketAccessExpiry(latestEventStart.getTime() ? latestEventStart : null, now),
      },
    }));
  }

  for (const { storeId, lines, attribution, contestantAttribution } of orderGroups) {
    let storeTotal = 0;
    const hasGroupBundle = lines.some((line) => line.isGroupBundle);
    const orderItemsCreate = [];

    for (const entry of lines) {
      const { item, product, unitPrice } = entry;
      if (product.type === "IN_PERSON_SESSION") {
        const maxCapacity = Number(product.maxCapacity) || 0;
        const ticketsSold = Number(product.ticketsSold) || 0;
        const availableTickets = maxCapacity - ticketsSold;

        if (maxCapacity <= 0) {
          throw new Error(`Product "${product.name}" is not configured for ticket sales`);
        }
        if (availableTickets < entry.issuedQuantity) {
          throw new Error(`Not enough tickets available for "${product.name}". Only ${availableTickets} left.`);
        }
      }

      storeTotal += unitPrice * item.quantity;
      orderItemsCreate.push({
        productId: item.productId,
        quantity: item.quantity,
        price: unitPrice,
        ticketTierId: item.ticketTierId,
        attendeeData: item.attendeeData,
        ...(entry.bundleGroupIds.length ? {
          bundles: {
            create: entry.bundleGroupIds.map((bundleGroupId) => ({
              bundleGroupId,
              paidAmountCents: BigInt(Math.round(unitPrice * 100)),
            })),
          },
        } : {}),
      });
    }

    const discountRate = coupon ? Number(coupon.discount) / 100 : 0;
    const couponDiscount = coupon && grandTotal > 0 ? storeTotal * discountRate : 0;
    const ambassadorDiscountRate = !hasGroupBundle && attribution?.source === "PROMO_CODE"
      ? Number(attribution.discountPercent) / 100
      : 0;
    const ambassadorDiscount = ambassadorDiscountRate > 0 ? storeTotal * ambassadorDiscountRate : 0;
    const discount = couponDiscount + ambassadorDiscount;
    const orderTotal = Math.max(0, Math.round((storeTotal - discount) * 100) / 100);

    transactionActions.push(
      prisma.order.create({
        data: {
          ...(userId ? { userId } : {}),
          ...(!userId ? { guestCheckoutId } : {}),
          storeId,
          total: orderTotal,
          paymentMethod: selectedPaymentMethod,
          paymentPhone: paymentPhone || undefined,
          checkoutRequestId: checkoutRequestId || undefined,
          deliveryType,
          pickupLocation,
          eventLocation,
          eventDate: eventDate ? new Date(eventDate) : undefined,
          buyerNotes,
          marketingSource: marketingSource ? String(marketingSource).slice(0, 50) : undefined,
          marketingMedium: marketingMedium ? String(marketingMedium).slice(0, 50) : undefined,
          marketingCampaign: marketingCampaign ? String(marketingCampaign).slice(0, 100) : undefined,
          shippingAddress: shippingAddress || undefined,
          isCouponUsed: Boolean(coupon),
          coupon: coupon ? { code: coupon.code, description: coupon.description, discount: Number(coupon.discount) } : undefined,
          ambassadorId: attribution?.ambassadorId,
          referralCodeUsed: attribution?.referralCode,
          attributionSource: attribution?.source,
          commissionRateSnapshot: attribution?.ambassadorId ? EVENT_TICKET_COMMISSION_RATE : undefined,
          eventContestantId: contestantAttribution?.id,
          contestantReferralCodeUsed: contestantAttribution?.referralCode,
          paymentInitiatedAt: selectedPaymentMethod === "PESAPAL" ? now : undefined,
          paymentExpiresAt: selectedPaymentMethod === "PESAPAL" ? paymentExpiresAt : undefined,
          orderItems: { create: orderItemsCreate },
        },
        include: { orderItems: true },
      })
    );
  }

  if (userId) {
    transactionActions.push(
      prisma.user.update({
        where: { id: userId },
        data: { cart: {} },
      })
    );
  }

  let transactionResults;
  try {
    transactionResults = await prisma.$transaction(transactionActions);
  } catch (error) {
    if (!userId && error?.code === "P2002") {
      const existing = await findGuestCheckoutByRequestId(guestCheckout.requestId);
      if (existing?.tokenHash === guestCheckout.tokenHash) {
        const previousOrders = await prisma.order.findMany({
          where: { guestCheckoutId: existing.id },
          include: { orderItems: true },
          orderBy: { createdAt: "asc" },
        });
        if (previousOrders.length) return previousOrders;
      }
      throw new Error("GUEST_CHECKOUT_REPLAY_FORBIDDEN");
    }
    throw error;
  }
  const orders = transactionResults.filter((res) => res && res.id && res.orderItems);

  return orders;
}
