import prisma from "@/lib/prisma";
import { getSellerNetAmount, recordOrderEarnings, recordRefundDebit } from "@/modules/earnings";

export function findPesapalCheckoutOrders(userId, orderIds) { return prisma.order.findMany({ where: { id: { in: orderIds }, userId, paymentMethod: "PESAPAL", isPaid: false }, select: { id: true, total: true } }); }
export function findPesapalCheckoutUser(userId) { return prisma.user.findUnique({ where: { id: userId }, select: { email: true } }); }
export function savePesapalCheckout(userId, orderIds, data) { return prisma.order.updateMany({ where: { id: { in: orderIds }, userId, isPaid: false }, data }); }
export function findPayHeroCheckoutOrders(userId, orderIds) { return prisma.order.findMany({ where: { id: { in: orderIds }, userId, paymentMethod: "PAYHERO", isPaid: false }, select: { id: true, total: true } }); }
export function savePayHeroCheckout(userId, orderIds, data) { return prisma.order.updateMany({ where: { id: { in: orderIds }, userId, isPaid: false }, data }); }
export function findPayHeroOrders(reference) { return prisma.order.findMany({ where: { payheroReference: reference }, include: { orderItems: true }, orderBy: { createdAt: "asc" } }); }
export async function settlePayHeroOrders(references, amount, receipt, phone) {
  const referenceList = [...new Set((Array.isArray(references) ? references : [references]).filter(Boolean))];
  return prisma.$transaction(async (tx) => {
    const orders = await tx.order.findMany({ where: { payheroReference: { in: referenceList }, isPaid: false }, include: { orderItems: { include: { product: true } }, store: { select: { userId: true } } }, orderBy: { createdAt: "asc" } });
    if (!orders.length) return { settled: false, alreadyPaid: true };
    const expectedAmount = orders.reduce((sum, order) => sum + Number(order.total), 0);
    if (amount != null && (!Number.isFinite(Number(amount)) || Math.abs(Number(amount) - expectedAmount) > 0.01)) return { settled: false, amountMismatch: true };
    const now = new Date();
    const claimed = await tx.order.updateMany({ where: { id: { in: orders.map((order) => order.id) }, isPaid: false, payheroCallbackProcessedAt: null }, data: { isPaid: true, paymentMethod: "PAYHERO", status: "CONFIRMED", payheroCallbackProcessedAt: now, paymentExpiresAt: null, generatedAt: now, mpesaReceipt: receipt || undefined, paymentPhone: phone || undefined } });
    if (!claimed.count) return { settled: false, alreadyPaid: true };
    const quantities = new Map();
    for (const order of orders) for (const item of order.orderItems) quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity);
    let capacityExceeded = false;
    for (const productId of [...quantities.keys()].sort()) {
      const rows = await tx.$queryRaw`SELECT "ticketsSold", "maxCapacity" FROM "Product" WHERE "id" = ${productId} FOR UPDATE`;
      const product = rows[0];
      if (Number(product?.maxCapacity) > 0 && Number(product.ticketsSold || 0) + quantities.get(productId) > Number(product.maxCapacity)) capacityExceeded = true;
    }
    for (const order of orders) {
      if (capacityExceeded) await tx.order.update({ where: { id: order.id }, data: { status: "REQUIRES_REVIEW" } });
      if (order.store?.userId) {
        await tx.vendorBalance.upsert({ where: { userId: order.store.userId }, create: { userId: order.store.userId, balance: getSellerNetAmount(order), heldAmount: 0 }, update: { balance: { increment: getSellerNetAmount(order) } } });
        await recordOrderEarnings(tx, order);
      }
      if (!capacityExceeded) for (const item of order.orderItems) await tx.product.update({ where: { id: item.productId }, data: { ticketsSold: { increment: item.quantity } } });
    }
    return { settled: true, capacityExceeded, orderIds: orders.map((order) => order.id) };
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
    const order = await tx.order.findFirst({
      where: { id: orderId, isPaid: false },
      include: { store: { select: { userId: true } } },
    });
    if (!order) return null;

    const claimed = await tx.order.updateMany({
      where: { id: orderId, isPaid: false, mpesaCallbackProcessedAt: null },
      data: {
        isPaid: true,
        paymentMethod: "MPESA",
        mpesaReceipt: data.receipt || undefined,
        mpesaPhone: data.phone || undefined,
        mpesaCallbackProcessedAt: new Date(),
        paymentExpiresAt: null,
        status: order.status === "BOOKING_REQUESTED" ? "VIEWING_SCHEDULED" : order.status === "VIEWING_SCHEDULED" ? "CONFIRMED" : order.status,
      },
    });
    if (!claimed.count) return null;

    if (order.store?.userId) {
      await tx.vendorBalance.upsert({
        where: { userId: order.store.userId },
        create: { userId: order.store.userId, balance: getSellerNetAmount(order), heldAmount: 0 },
        update: { balance: { increment: getSellerNetAmount(order) } },
      });
      await recordOrderEarnings(tx, order);
    }

    return tx.order.findUnique({ where: { id: orderId } });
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
  return prisma.order.findUnique({ where: { id }, include: { store: { select: { userId: true, name: true } }, refunds: true } });
}

export function applyOrderReconciliation(order, updateData, refundReason) {
  return prisma.$transaction(async (tx) => {
    if (refundReason) {
      const refund = await tx.refund.create({ data: { orderId: order.id, userId: order.userId, amount: order.total, reason: refundReason, status: "PENDING" } });
      await recordRefundDebit(tx, refund);
    }
    return tx.order.update({
      where: { id: order.id }, data: updateData,
      include: { store: { select: { name: true } }, user: { select: { name: true, email: true } } },
    });
  });
}
