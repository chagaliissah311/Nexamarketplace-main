import prisma from "@/lib/prisma";
import { getSellerNetAmount, recordOrderEarnings, recordRefundDebit } from "@/modules/earnings";
import {
  adjustCommissionForRefund,
  createLatePaymentRefundRequest,
  createTicketCommissionsForPaidOrders,
  isCancelledTicketOrder,
  lockTicketOrderEvents,
} from "@/modules/ambassadors/index.js";

export function findPesapalCheckoutOrders(userId, orderIds) { return prisma.order.findMany({ where: { id: { in: orderIds }, userId, paymentMethod: "PESAPAL", isPaid: false }, select: { id: true, total: true } }); }
export function findPesapalCheckoutUser(userId) { return prisma.user.findUnique({ where: { id: userId }, select: { email: true } }); }
export function savePesapalCheckout(userId, orderIds, data) { return prisma.order.updateMany({ where: { id: { in: orderIds }, userId, isPaid: false }, data }); }
export function findPayHeroCheckoutOrders(owner, orderIds) {
  const where = owner.userId ? { userId: owner.userId } : { guestCheckoutId: owner.guestCheckoutId };
  return prisma.order.findMany({
    where: { id: { in: orderIds }, ...where, paymentMethod: "PAYHERO", isPaid: false },
    select: {
      id: true,
      total: true,
      payheroReference: true,
      payheroMerchantReference: true,
      paymentRedirectUrl: true,
      paymentExpiresAt: true,
      orderItems: { include: { product: { select: { type: true } } } },
      guestCheckout: { select: { name: true, email: true } },
    },
  });
}
export function savePayHeroCheckout(owner, orderIds, data) {
  const where = owner.userId
    ? { userId: owner.userId, isPaid: false }
    : { guestCheckoutId: owner.guestCheckoutId, payheroMerchantReference: data.payheroMerchantReference };
  return prisma.order.updateMany({ where: { id: { in: orderIds }, ...where, isPaid: false }, data });
}
export function findNexaPayCheckoutOrders(owner, orderIds) {
  const where = owner.userId ? { userId: owner.userId } : { guestCheckoutId: owner.guestCheckoutId };
  return prisma.order.findMany({
    where: { id: { in: orderIds }, ...where, paymentMethod: "NEXAPAY", isPaid: false },
    select: {
      id: true,
      total: true,
      isPaid: true,
      nexaPayReference: true,
      orderItems: { include: { product: { select: { type: true } } } },
      guestCheckout: { select: { name: true, email: true } },
    },
  });
}
export function saveNexaPayCheckout(owner, orderIds, data, { requireUnclaimed = false, reference } = {}) {
  const where = owner.userId
    ? { userId: owner.userId }
    : { guestCheckoutId: owner.guestCheckoutId };
  return prisma.order.updateMany({
    where: {
      id: { in: orderIds },
      ...where,
      paymentMethod: "NEXAPAY",
      isPaid: false,
      ...(requireUnclaimed ? { nexaPayReference: null } : reference ? { nexaPayReference: reference } : {}),
    },
    data,
  });
}
export function findNexaPayOrdersByReferences({ accountReference } = {}) {
  if (!accountReference) return Promise.resolve([]);
  return prisma.order.findMany({
    where: {
      paymentMethod: "NEXAPAY",
      nexaPayReference: accountReference,
    },
    include: { orderItems: { include: { product: { select: { type: true } } } } },
    orderBy: { createdAt: "asc" },
  });
}
export function failNexaPayOrdersByReferences({ accountReference, checkoutRequestId } = {}) {
  if (!accountReference || !checkoutRequestId) return Promise.resolve({ count: 0 });
  return prisma.order.updateMany({
    where: {
      paymentMethod: "NEXAPAY",
      isPaid: false,
      nexaPayReference: accountReference,
      checkoutRequestId,
    },
    data: {
      nexaPayReference: null,
      checkoutRequestId: null,
      paymentInitiatedAt: null,
      paymentExpiresAt: null,
    },
  });
}

export async function claimGuestPayHeroCheckout(guestCheckoutId, orderIds, merchantReference, now) {
  const pendingClaim = "GUEST_PAYHERO_CLAIM_RACE";
  try {
    return await prisma.$transaction(async (tx) => {
      const orders = await tx.order.findMany({
        where: { id: { in: orderIds }, guestCheckoutId, paymentMethod: "PAYHERO", isPaid: false },
        select: {
          id: true,
          payheroReference: true,
          payheroMerchantReference: true,
          paymentRedirectUrl: true,
          paymentExpiresAt: true,
        },
      });
      if (orders.length !== orderIds.length) return { state: "unavailable" };

      const references = new Set(orders.map((order) => order.payheroMerchantReference).filter(Boolean));
      if (references.size) {
        if (references.size !== 1 || orders.some((order) => !references.has(order.payheroMerchantReference))) {
          return { state: "unavailable" };
        }
        const [order] = orders;
        if (orders.every((item) =>
          item.payheroReference &&
          item.paymentRedirectUrl &&
          item.paymentExpiresAt > now &&
          item.payheroReference === order.payheroReference &&
          item.paymentRedirectUrl === order.paymentRedirectUrl
        )) {
          return { state: "ready", reference: order.payheroReference, redirectUrl: order.paymentRedirectUrl };
        }
        return {
          state: orders.some((item) => item.paymentExpiresAt > now) ? "pending" : "expired",
        };
      }

      const claimed = await tx.order.updateMany({
        where: {
          id: { in: orderIds },
          guestCheckoutId,
          paymentMethod: "PAYHERO",
          isPaid: false,
          payheroMerchantReference: null,
        },
        data: {
          payheroMerchantReference: merchantReference,
          paymentInitiatedAt: now,
          paymentExpiresAt: new Date(now.getTime() + 15 * 60 * 1000),
        },
      });
      if (claimed.count !== orderIds.length) throw new Error(pendingClaim);
      return { state: "claimed" };
    });
  } catch (error) {
    if (error?.message === pendingClaim) return { state: "pending" };
    throw error;
  }
}

export function releaseGuestPayHeroCheckout(guestCheckoutId, orderIds, merchantReference) {
  return prisma.order.updateMany({
    where: {
      id: { in: orderIds },
      guestCheckoutId,
      isPaid: false,
      payheroMerchantReference: merchantReference,
    },
    data: {
      payheroMerchantReference: null,
      paymentInitiatedAt: null,
      paymentExpiresAt: null,
    },
  });
}

export async function reserveTicketTierInventory(tx, orders) {
  const quantities = new Map();
  for (const order of orders) {
    for (const item of order.orderItems || []) {
      if (item.ticketTierId) quantities.set(item.ticketTierId, (quantities.get(item.ticketTierId) || 0) + item.quantity);
    }
  }
  if (!quantities.size) return true;

  const tiers = new Map();
  for (const tierId of [...quantities.keys()].sort()) {
    const rows = await tx.$queryRaw`
      SELECT "id", "soldCount", "capacity" FROM "EventTicketTier"
      WHERE "id" = ${tierId} FOR UPDATE
    `;
    const tier = rows[0];
    if (!tier || (tier.capacity != null && Number(tier.soldCount || 0) + quantities.get(tierId) > Number(tier.capacity))) {
      return false;
    }
    tiers.set(tierId, tier);
  }

  for (const [tierId, tier] of tiers) {
    const reserved = await tx.eventTicketTier.updateMany({
      where: { id: tierId, soldCount: Number(tier.soldCount || 0) },
      data: { soldCount: { increment: quantities.get(tierId) } },
    });
    if (reserved.count !== 1) throw new Error("TICKET_TIER_INVENTORY_CHANGED");
  }
  return true;
}
export function findPayHeroOrdersByReferences(references) {
  const referenceList = [...new Set((Array.isArray(references) ? references : [references]).filter(Boolean))];
  if (!referenceList.length) return Promise.resolve([]);
  return prisma.order.findMany({
    where: { OR: [{ payheroReference: { in: referenceList } }, { payheroMerchantReference: { in: referenceList } }] },
    include: { orderItems: { include: { product: true } }, store: { select: { userId: true } } },
    orderBy: { createdAt: "asc" },
  });
}

export function findPendingPayHeroOrders(userId, limit = 5, now = new Date()) {
  const recentPaymentsCutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  return prisma.order.findMany({
    where: {
      userId,
      paymentMethod: "PAYHERO",
      isPaid: false,
      payheroReference: { not: null },
      paymentInitiatedAt: { gte: recentPaymentsCutoff },
      status: { notIn: ["CANCELLED", "REFUNDED", "REQUIRES_REVIEW"] },
    },
    orderBy: { paymentInitiatedAt: "desc" },
    take: Math.min(Math.max(Number(limit) || 5, 1), 10),
    distinct: ["payheroReference"],
    select: { payheroReference: true, payheroMerchantReference: true },
  });
}

export async function settleVerifiedPayHeroOrders(references, amount, receipt, phone) {
  const referenceList = [...new Set((Array.isArray(references) ? references : [references]).filter(Boolean))];
  if (!referenceList.length) return { settled: false, alreadyPaid: true, orderIds: [] };
  return prisma.$transaction(async (tx) => {
    const orders = await tx.order.findMany({
      where: { OR: [{ payheroReference: { in: referenceList } }, { payheroMerchantReference: { in: referenceList } }] },
      include: {
        orderItems: { include: { product: { include: { event: { select: { id: true, status: true } } } } } },
        store: { select: { userId: true } },
        refunds: true,
      },
      orderBy: { createdAt: "asc" },
    });
    if (!orders.length) return { settled: false, alreadyPaid: true };
    const expectedAmount = orders.reduce((sum, order) => sum + Number(order.total), 0);
    if (amount != null && (!Number.isFinite(Number(amount)) || Math.abs(Number(amount) - expectedAmount) > 0.01)) return { settled: false, amountMismatch: true };
    const eventStatuses = await lockTicketOrderEvents(tx, orders);
    const orderIds = orders.map((order) => order.id);
    const pendingOrders = orders.filter((order) => !order.isPaid);
    if (!pendingOrders.length) {
      return { settled: false, alreadyPaid: true, capacityExceeded: orders.some((order) => order.status === "REQUIRES_REVIEW"), orderIds };
    }
    const now = new Date();
    const claimedOrders = [];
    for (const order of pendingOrders) {
      const lateCancelledPayment = isCancelledTicketOrder(order, eventStatuses);
      const claim = await tx.order.updateMany({
        where: { id: order.id, isPaid: false, payheroCallbackProcessedAt: null },
        data: {
          isPaid: true,
          paymentMethod: "PAYHERO",
          status: lateCancelledPayment ? "REQUIRES_REVIEW" : "CONFIRMED",
          payheroCallbackProcessedAt: now,
          paymentExpiresAt: null,
          generatedAt: now,
          mpesaReceipt: receipt || undefined,
          paymentPhone: phone || undefined,
        },
      });
      if (!claim.count) continue;
      claimedOrders.push({ ...order, lateCancelledPayment });
      if (lateCancelledPayment) await createLatePaymentRefundRequest(tx, order);
    }
    if (!claimedOrders.length) {
      return { settled: false, alreadyPaid: true, capacityExceeded: orders.some((order) => order.status === "REQUIRES_REVIEW"), orderIds };
    }
    const fulfillableOrders = claimedOrders.filter((order) => !order.lateCancelledPayment);
    const lateCancelledOrderIds = claimedOrders.filter((order) => order.lateCancelledPayment).map((order) => order.id);
    const quantities = new Map();
    for (const order of fulfillableOrders) for (const item of order.orderItems) quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity);
    let capacityExceeded = false;
    for (const productId of [...quantities.keys()].sort()) {
      const rows = await tx.$queryRaw`SELECT "ticketsSold", "maxCapacity" FROM "Product" WHERE "id" = ${productId} FOR UPDATE`;
      const product = rows[0];
      if (Number(product?.maxCapacity) > 0 && Number(product.ticketsSold || 0) + quantities.get(productId) > Number(product.maxCapacity)) capacityExceeded = true;
    }
    if (!capacityExceeded && !await reserveTicketTierInventory(tx, fulfillableOrders)) capacityExceeded = true;
    for (const order of fulfillableOrders) {
      if (capacityExceeded) await tx.order.update({ where: { id: order.id }, data: { status: "REQUIRES_REVIEW" } });
      if (order.store?.userId) {
        await tx.vendorBalance.upsert({ where: { userId: order.store.userId }, create: { userId: order.store.userId, balance: getSellerNetAmount(order), heldAmount: 0 }, update: { balance: { increment: getSellerNetAmount(order) } } });
        await recordOrderEarnings(tx, order);
      }
      if (!capacityExceeded) for (const item of order.orderItems) await tx.product.update({ where: { id: item.productId }, data: { ticketsSold: { increment: item.quantity } } });
    }
    await createTicketCommissionsForPaidOrders(tx, fulfillableOrders.map((order) => order.id), now);
    return { settled: true, capacityExceeded, orderIds: fulfillableOrders.map((order) => order.id), lateCancelledOrderIds };
  });
}

export function findPesapalOrders(trackingId, merchantReference) {
  return prisma.order.findMany({
    where: {
      OR: [
        { pesapalTrackingId: trackingId },
        ...(merchantReference ? [{ pesapalMerchantReference: merchantReference }] : []),
      ],
    },
    include: { orderItems: { include: { product: { select: { type: true } } } } }, orderBy: { createdAt: "asc" },
  });
}

export async function findPesapalTrackingIdByMerchantReference(merchantReference) {
  if (!merchantReference) return null;
  const order = await prisma.order.findFirst({
    where: { pesapalMerchantReference: merchantReference },
    select: { pesapalTrackingId: true },
  });
  return order?.pesapalTrackingId || null;
}

export function findPendingPesapalTrackingIds(userId, limit = 3, now = new Date()) {
  const reconciliationCutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  return prisma.order.findMany({
    where: {
      userId,
      isPaid: false,
      pesapalTrackingId: { not: null },
      paymentInitiatedAt: { gte: reconciliationCutoff },
    },
    orderBy: { paymentInitiatedAt: "desc" },
    take: Math.min(Math.max(Number(limit) || 3, 1), 5),
    distinct: ["pesapalTrackingId"],
    select: { pesapalTrackingId: true },
  });
}

export function findPendingMpesaOrders(userId, limit = 10) {
  return prisma.order.findMany({
    where: {
      userId,
      paymentMethod: "MPESA",
      isPaid: false,
      checkoutRequestId: { not: null },
      status: { notIn: ["CANCELLED", "REFUNDED", "REQUIRES_REVIEW"] },
    },
    orderBy: { paymentInitiatedAt: "desc" },
    take: Math.min(Math.max(Number(limit) || 10, 1), 20),
    select: { id: true, userId: true, storeId: true, total: true, status: true, checkoutRequestId: true },
  });
}

export function settleVerifiedMpesaOrder(orderId, data) {
  return prisma.$transaction(async (tx) => {
    const nexapayReferenceGuard = data.paymentMethod === "NEXAPAY"
      ? {
        paymentMethod: "NEXAPAY",
        nexaPayReference: data.nexaPayReference,
        checkoutRequestId: data.checkoutRequestId,
      }
      : {};
    if (data.paymentMethod === "NEXAPAY" &&
      (!data.nexaPayReference || !data.checkoutRequestId)) return null;
    const order = await tx.order.findFirst({
      where: { id: orderId, isPaid: false, ...nexapayReferenceGuard },
      include: {
        store: { select: { userId: true } },
        orderItems: {
          include: {
            product: { include: { event: { select: { id: true, status: true } } } },
          },
        },
        refunds: true,
      },
    });
    if (!order) return null;

    const eventStatuses = await lockTicketOrderEvents(tx, [order]);
    const lateCancelledPayment = isCancelledTicketOrder(order, eventStatuses);
    const claimed = await tx.order.updateMany({
      where: { id: orderId, isPaid: false, mpesaCallbackProcessedAt: null, ...nexapayReferenceGuard },
      data: {
        isPaid: true,
        paymentMethod: data.paymentMethod || "MPESA",
        mpesaReceipt: data.receipt || undefined,
        mpesaPhone: data.phone || undefined,
        mpesaCallbackProcessedAt: new Date(),
        paymentExpiresAt: null,
        status: lateCancelledPayment
          ? "REQUIRES_REVIEW"
          : order.status === "BOOKING_REQUESTED" ? "VIEWING_SCHEDULED" : order.status === "VIEWING_SCHEDULED" ? "CONFIRMED" : order.status,
      },
    });
    if (!claimed.count) return null;

    if (lateCancelledPayment) {
      await createLatePaymentRefundRequest(tx, order);
      return { order: await tx.order.findUnique({ where: { id: orderId } }), lateCancelledPayment: true };
    }

    if (order.store?.userId) {
      await tx.vendorBalance.upsert({
        where: { userId: order.store.userId },
        create: { userId: order.store.userId, balance: getSellerNetAmount(order), heldAmount: 0 },
        update: { balance: { increment: getSellerNetAmount(order) } },
      });
      await recordOrderEarnings(tx, order);
    }

    await createTicketCommissionsForPaidOrders(tx, [orderId]);
    return { order: await tx.order.findUnique({ where: { id: orderId } }), lateCancelledPayment: false };
  });
}

export function findOrdersForEntitlements(orderIds) {
  return prisma.order.findMany({
    where: { id: { in: orderIds }, isPaid: true },
    include: { orderItems: { include: { product: true } } },
  });
}

export function runPaymentTransaction(work) { return prisma.$transaction(work); }
export function findPaymentOrders(ids) { return prisma.order.findMany({ where: { id: { in: ids } }, select: { id: true, userId: true, total: true, isPaid: true, paymentMethod: true } }); }
export function findPaymentVotes(ids) { return prisma.vote.findMany({ where: { id: { in: ids } }, select: { id: true, userId: true, totalPrice: true, paymentStatus: true, paymentExpiresAt: true } }); }
export function findProcessingVotes(userId, now) { return prisma.vote.findMany({ where: { userId, paymentStatus: "PROCESSING", checkoutRequestId: { not: null }, paymentExpiresAt: { gte: now } }, select: { id: true, checkoutRequestId: true, phoneNumber: true, totalPrice: true, paymentStatus: true } }); }
export function claimVotePayment(id, userId, now) { return prisma.vote.updateMany({ where: { id, userId, paymentStatus: "PENDING", paymentExpiresAt: { gt: now } }, data: { paymentStatus: "PROCESSING" } }); }
export function releaseVotePayment(id) { return prisma.vote.updateMany({ where: { id, paymentStatus: "PROCESSING", checkoutRequestId: null }, data: { paymentStatus: "PENDING" } }); }
export function attachStkCheckout(orderIds, voteIds, checkoutRequestId, phone) {
  return prisma.$transaction(async (tx) => {
    if (orderIds.length) await tx.order.updateMany({ where: { id: { in: orderIds } }, data: { checkoutRequestId, mpesaPhone: phone } });
    if (voteIds.length) await tx.vote.updateMany({ where: { id: { in: voteIds }, paymentStatus: "PROCESSING" }, data: { checkoutRequestId } });
  });
}

export function findOrdersForReconciliation(status, limit, now = new Date()) {
  const where = {
    OR: [
      { status: "REQUIRES_REVIEW" },
      { status: "VIEWING_SCHEDULED", paymentExpiresAt: { lt: now }, isPaid: false },
      { mpesaAmountMismatch: { not: null } },
    ],
    ...(status ? { status } : {}),
  };
  return Promise.all([
    prisma.order.findMany({
      where, orderBy: { createdAt: "desc" }, take: limit,
      include: {
        user: { select: { id: true, name: true, email: true } },
        store: { select: { id: true, name: true, userId: true } },
        orderItems: { include: { product: { select: { name: true, type: true } } } },
        refunds: { orderBy: { createdAt: "desc" } },
      },
    }),
    prisma.order.count({ where }),
  ]);
}

export function findOrderForReconciliation(id) {
  return prisma.order.findUnique({
    where: { id },
    include: {
      store: { select: { userId: true, name: true } },
      refunds: true,
      orderItems: {
        include: {
          product: { include: { event: { select: { id: true, status: true } } } },
        },
      },
    },
  });
}

export function applyOrderReconciliation(order, updateData, refundReason, actorId) {
  return prisma.$transaction(async (tx) => {
    const eventStatuses = await lockTicketOrderEvents(tx, [order]);
    const lateCancelledPayment = updateData.isPaid && isCancelledTicketOrder(order, eventStatuses);
    const dataToApply = lateCancelledPayment
      ? { ...updateData, status: "REQUIRES_REVIEW" }
      : updateData;
    const resolvedRefundReason = refundReason || (lateCancelledPayment
      ? "Payment confirmed after ticket order or event cancellation; manual review required"
      : null);
    let newlyPaid = false;
    if (dataToApply.isPaid && !order.isPaid) {
      const claim = await tx.order.updateMany({
        where: { id: order.id, isPaid: false },
        data: dataToApply,
      });
      if (!claim.count) {
        return tx.order.findUnique({
          where: { id: order.id },
          include: { store: { select: { name: true } }, user: { select: { name: true, email: true } } },
        });
      }
      newlyPaid = true;
    } else {
      await tx.order.update({ where: { id: order.id }, data: dataToApply });
    }

    if (newlyPaid && dataToApply.status !== "REQUIRES_REVIEW" && order.store?.userId) {
      const paidOrder = { ...order, ...dataToApply };
      await tx.vendorBalance.upsert({
        where: { userId: order.store.userId },
        create: { userId: order.store.userId, balance: getSellerNetAmount(paidOrder), heldAmount: 0 },
        update: { balance: { increment: getSellerNetAmount(paidOrder) } },
      });
      await recordOrderEarnings(tx, { ...paidOrder, store: order.store });
    }

    if (lateCancelledPayment) {
      const refund = await createLatePaymentRefundRequest(tx, order);
      if (order.isPaid) await recordRefundDebit(tx, refund);
    } else if (resolvedRefundReason) {
      await tx.refund.create({
        data: { orderId: order.id, userId: order.userId, amount: order.total, reason: resolvedRefundReason, status: "PENDING" },
      });
    }
    if (
      resolvedRefundReason ||
      ["CANCELLED", "REFUNDED"].includes(dataToApply.status) ||
      (dataToApply.status === "REQUIRES_REVIEW" && isCancelledTicketOrder(order, eventStatuses))
    ) {
      const refunds = await tx.refund.findMany({
        where: { orderId: order.id, status: { in: ["PENDING", "PROCESSING"] } },
      });
      for (const refund of refunds) {
        if (order.isPaid) await recordRefundDebit(tx, refund);
        await adjustCommissionForRefund(tx, {
          order,
          refund,
          actorId,
          reason: refund.reason || refundReason || "Order cancelled or refunded",
        });
      }
    }

    const updatedOrder = await tx.order.findUnique({
      where: { id: order.id },
      include: { store: { select: { name: true } }, user: { select: { name: true, email: true } } },
    });
    if (updatedOrder?.isPaid && updatedOrder.status !== "REQUIRES_REVIEW") {
      await createTicketCommissionsForPaidOrders(tx, [updatedOrder.id]);
    }
    return updatedOrder;
  });
}
