import { classifyListing, LISTING_KIND } from "@/modules/catalog/index.js";
import { paidOrderStatus } from "@/modules/orders/index.js";
import { getSellerNetAmount, recordOrderEarnings } from "@/modules/earnings/index.js";
import { getPesapalTransactionStatus } from "@/lib/pesapal";
import logger from "@/lib/logger";
import { amountsMatch, getPesapalAmount, normalizePesapalStatus, PAYMENT_RESULT } from "./payment-state.js";
import { findOrdersForEntitlements, findPendingPesapalTrackingIds, findPesapalOrders, findPesapalTrackingIdByMerchantReference, runPaymentTransaction } from "./payments.repository.js";

const log = logger.child({ module: "payments.pesapal" });

export async function reconcilePendingPesapalOrdersForUser(userId) {
  if (!userId) return [];
  const pending = await findPendingPesapalTrackingIds(userId);
  const results = await Promise.allSettled(
    pending.map(({ pesapalTrackingId }) => settlePesapalPayment(pesapalTrackingId)),
  );

  results.forEach((result, index) => {
    if (result.status === "rejected") {
      log.warn(
        { err: result.reason, trackingId: pending[index]?.pesapalTrackingId },
        "Pending Pesapal payment reconciliation failed",
      );
    }
  });

  return results;
}

export async function settlePesapalPayment(trackingId, merchantReference) {
  trackingId ||= await findPesapalTrackingIdByMerchantReference(merchantReference);
  if (!trackingId) return { settled: false, reason: "Tracking ID is required" };
  const providerResult = await getPesapalTransactionStatus(trackingId);
  const providerStatus = normalizePesapalStatus(providerResult);
  if (providerStatus !== PAYMENT_RESULT.COMPLETED) return { settled: false, statusCode: String(providerResult.status_code ?? providerResult.statusCode ?? ""), providerStatus, providerResult };

  const orders = await findPesapalOrders(trackingId, merchantReference);
  if (!orders.length) return { settled: false, reason: "Order not found", providerResult };
  const expectedAmount = orders.reduce((sum, order) => sum + Number(order.total), 0);
  const receivedAmount = getPesapalAmount(providerResult);
  if (!amountsMatch(expectedAmount, receivedAmount)) {
    log.error({ trackingId, expectedAmount, receivedAmount }, "Pesapal amount mismatch");
    return { settled: false, reason: "Amount mismatch", providerResult };
  }

  const result = await runPaymentTransaction(async (tx) => {
    const pendingOrders = await tx.order.findMany({
      where: { id: { in: orders.map(({ id }) => id) }, isPaid: false },
      include: { orderItems: { include: { product: true } }, store: { select: { userId: true } } },
    });
    if (!pendingOrders.length) {
      return { alreadyPaid: true, orderIds: orders.map(({ id }) => id) };
    }

    // Only the callback that claims an unpaid order may credit its seller or
    // reserve inventory. Concurrent/retried callbacks must not repeat either.
    const claimedOrders = [];
    const now = new Date();
    for (const order of [...pendingOrders].sort((a, b) => a.id.localeCompare(b.id))) {
      const claim = await tx.order.updateMany({
        where: { id: order.id, isPaid: false },
        data: { isPaid: true, status: paidOrderStatus(order.status), paymentExpiresAt: null, generatedAt: now },
      });
      if (claim.count) claimedOrders.push(order);
    }
    if (!claimedOrders.length) return { alreadyPaid: true, orderIds: orders.map(({ id }) => id) };

    const quantities = new Map();
    for (const order of claimedOrders) for (const item of order.orderItems) quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity);
    const listingKinds = new Map();
    let capacityExceeded = false;
    for (const productId of [...quantities.keys()].sort()) {
      const rows = await tx.$queryRaw`SELECT "type", "category", "isCustomService", "ticketsSold", "maxCapacity" FROM "Product" WHERE "id" = ${productId} FOR UPDATE`;
      const product = rows[0];
      const kind = classifyListing(product);
      listingKinds.set(productId, kind);
      const capacityLimited = kind === LISTING_KIND.EVENT && Number(product?.maxCapacity) > 0;
      if (capacityLimited && Number(product.ticketsSold || 0) + quantities.get(productId) > Number(product.maxCapacity)) {
        capacityExceeded = true;
      }
    }

    for (const order of claimedOrders) {
      if (capacityExceeded) await tx.order.update({ where: { id: order.id }, data: { status: "REQUIRES_REVIEW" } });
      if (order.store?.userId) {
        const net = getSellerNetAmount(order);
        await tx.vendorBalance.upsert({ where: { userId: order.store.userId }, create: { userId: order.store.userId, balance: net, heldAmount: 0 }, update: { balance: { increment: net } } });
        await recordOrderEarnings(tx, order);
      }
      for (const item of order.orderItems) if (!capacityExceeded && listingKinds.get(item.productId) === LISTING_KIND.EVENT) await tx.product.update({ where: { id: item.productId }, data: { ticketsSold: { increment: item.quantity } } });
    }
    return { capacityExceeded, orderIds: orders.map(({ id }) => id) };
  });

  // Fulfillment must never roll back a provider-verified payment. A callback
  // retry can issue missing access without crediting the seller again.
  let fulfillmentPending = false;
  if (!result.capacityExceeded) {
    try {
      const paidOrders = await findOrdersForEntitlements(result.orderIds);
      for (const order of paidOrders) {
        if (["CANCELLED", "EXPIRED", "REFUNDED", "DISPUTED", "REQUIRES_REVIEW"].includes(order.status)) continue;
        await runPaymentTransaction(async (tx) => {
          await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${order.id} FOR UPDATE`;
          for (const item of order.orderItems) {
            if (!item.product) continue;
            await import("@/modules/entertainment/index.js").then(({ createPurchaseEntitlements }) =>
              createPurchaseEntitlements({ userId: order.userId, orderId: order.id, product: item.product, quantity: item.quantity, ticketTierId: item.ticketTierId, attendeeData: item.attendeeData, db: tx })
            );
          }
        });
      }
    } catch (error) {
      fulfillmentPending = true;
      log.error({ err: error, trackingId, orderIds: result.orderIds }, "Pesapal payment recorded; fulfillment needs retry");
    }
  }
  return { settled: true, ...result, fulfillmentPending, providerResult };
}
