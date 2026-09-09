// Checkout application service. Consumers import through modules/orders/index.js.
import prisma from "@/lib/prisma";
import { createPurchaseEntitlements } from "@/modules/entertainment/index.js";

const supportedPaymentMethods = ["PESAPAL", "MPESA"];

function isValidItem(item) {
  if (!item || typeof item !== "object") return false;
  const { productId, quantity } = item;
  if (typeof productId !== "string" || !productId.trim()) return false;
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty <= 0 || qty > 100) return false;
  return true;
}

export async function placeOrder(userId, { items, paymentMethod, paymentPhone, deliveryType, pickupLocation, eventLocation, eventDate, buyerNotes, shippingAddress, couponCode, checkoutRequestId, marketingSource, marketingMedium, marketingCampaign }) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Invalid items");
  }

  if (!supportedPaymentMethods.includes(paymentMethod)) {
    throw new Error(`Payment method ${paymentMethod || "UNKNOWN"} is not supported`);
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

  const productIds = sanitizedItems.map((item) => item.productId);

  let coupon = null;
  if (couponCode) {
    coupon = await prisma.coupon.findUnique({ where: { code: String(couponCode).trim().toUpperCase() } });
    if (!coupon || new Date(coupon.expiresAt) <= new Date()) throw new Error("Coupon is invalid or expired");
    if (coupon.forNewUser && await prisma.order.findFirst({ where: { userId }, select: { id: true } })) throw new Error("This coupon is for new users only");
    if (coupon.forMember && !await prisma.userSubscription.findFirst({ where: { userId, status: "ACTIVE", OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }] }, select: { id: true } })) throw new Error("This coupon is for members only");
    const discount = Number(coupon.discount);
    if (!Number.isFinite(discount) || discount <= 0 || discount > 100) throw new Error("Coupon discount is invalid");
  }

  const [products, checkingUser] = await Promise.all([
    prisma.product.findMany({
      where: { id: { in: productIds }, isAvailable: true },
      select: { id: true, price: true, type: true, maxCapacity: true, name: true, storeId: true, ticketsSold: true, event: { select: { id: true, ticketTiers: true } } },
    }),
    prisma.user.findUnique({ where: { id: userId }, select: { role: true } }),
  ]);

  if (products.length !== productIds.length) {
    throw new Error("One or more products are unavailable or invalid");
  }
  if (coupon?.storeId && products.some((product) => product.storeId !== coupon.storeId)) throw new Error("Coupon does not apply to every item in this checkout");
  if (coupon?.eventId && products.some((product) => product.event?.id !== coupon.eventId)) throw new Error("Coupon does not apply to this event");

  if (checkingUser?.role === "ADMIN") {
    throw new Error("Admin accounts cannot place orders. Use a buyer account.");
  }

  const storeIds = [...new Set(products.map((p) => p.storeId))];
  const storeOwners = await prisma.store.findMany({
    where: { id: { in: storeIds } },
    select: { id: true, userId: true },
  });
  const storeOwnerMap = Object.fromEntries(storeOwners.map((s) => [s.id, s.userId]));

  const itemsByStore = {};
  for (const item of sanitizedItems) {
    const product = products.find((p) => p.id === item.productId);
    if (!product) throw new Error("Product not found");

    const storeOwnerId = storeOwnerMap[product.storeId];
    if (storeOwnerId === userId) {
      throw new Error("You cannot order your own products.");
    }

    if (!product.storeId) {
      throw new Error(`Product "${product.name}" is missing storeId and cannot be ordered.`);
    }

    let unitPrice = Number(product.price) || 0;
    if (item.ticketTierId) {
      const tier = product.event?.ticketTiers?.find((candidate) => candidate.id === item.ticketTierId && candidate.isActive);
      if (!tier) throw new Error(`Ticket tier is unavailable for "${product.name}"`);
      const now = new Date();
      if (tier.saleStartsAt && new Date(tier.saleStartsAt) > now) throw new Error(`Ticket sales have not started for "${tier.name}"`);
      if (tier.saleEndsAt && new Date(tier.saleEndsAt) <= now) throw new Error(`Ticket sales have ended for "${tier.name}"`);
      const remaining = tier.capacity == null ? Number.MAX_SAFE_INTEGER : Number(tier.capacity) - Number(tier.soldCount || 0);
      if (remaining < item.quantity) throw new Error(`Not enough ${tier.name} tickets available. Only ${Math.max(remaining, 0)} left.`);
      unitPrice = Number(tier.price);
    }
    if (!itemsByStore[product.storeId]) {
      itemsByStore[product.storeId] = [];
    }
    itemsByStore[product.storeId].push({ item, product, unitPrice });
  }

  const transactionActions = [];
  
  // ⏱️ PAYMENT TTL: 15 minutes for pending gateway payments
  const paymentTTL = 15 * 60 * 1000; // 15 minutes in milliseconds
  const now = new Date();
  const paymentExpiresAt = new Date(now.getTime() + paymentTTL);
  const grandTotal = Object.values(itemsByStore).flat().reduce((sum, { item, unitPrice }) => sum + unitPrice * item.quantity, 0);

  for (const storeId of Object.keys(itemsByStore)) {
    const storeGroup = itemsByStore[storeId];
    let storeTotal = 0;
    const orderItemsCreate = [];

    for (const { item, product, unitPrice } of storeGroup) {
      if (product.type === "IN_PERSON_SESSION") {
        const maxCapacity = Number(product.maxCapacity) || 0;
        const ticketsSold = Number(product.ticketsSold) || 0;
        const availableTickets = maxCapacity - ticketsSold;

        if (maxCapacity <= 0) {
          throw new Error(`Product "${product.name}" is not configured for ticket sales`);
        }
        if (availableTickets < item.quantity) {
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
      });
    }

    const discountRate = coupon ? Number(coupon.discount) / 100 : 0;
    const discount = coupon && grandTotal > 0 ? storeTotal * discountRate : 0;
    const orderTotal = Math.max(0, Math.round((storeTotal - discount) * 100) / 100);

    transactionActions.push(
      prisma.order.create({
        data: {
          userId,
          storeId,
          total: orderTotal,
          paymentMethod,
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
          paymentInitiatedAt: paymentMethod === "PESAPAL" ? now : undefined,
          paymentExpiresAt: paymentMethod === "PESAPAL" ? paymentExpiresAt : undefined,
          orderItems: { create: orderItemsCreate },
        },
        include: { orderItems: true },
      })
    );
  }

  transactionActions.push(
    prisma.user.update({
      where: { id: userId },
      data: { cart: {} },
    })
  );

  const transactionResults = await prisma.$transaction(transactionActions);
  const orders = transactionResults.filter((res) => res && res.id && res.orderItems);

  return orders;
}
