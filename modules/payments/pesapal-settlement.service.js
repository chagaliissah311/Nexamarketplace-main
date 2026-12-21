import { classifyListing, LISTING_KIND } from "@/modules/catalog/index.js";
import { paidOrderStatus } from "@/modules/orders/index.js";
import { getSellerNetAmount, recordOrderEarnings } from "@/modules/earnings/index.js";
import { getPesapalTransactionStatus } from "@/lib/pesapal";
import logger from "@/lib/logger";
import { amountsMatch, getPesapalAmount, normalizePesapalStatus, PAYMENT_RESULT } from "./payment-state.js";
import { findPendingPesapalTrackingIds, findPesapalOrders, findPesapalTrackingIdByMerchantReference, reserveTicketTierInventory, runPaymentTransaction } from "./payments.repository.js";
import { queueOrderFulfillment } from "@/modules/orders";
import { getOrderItemIssuedQuantity } from "@/modules/orders/group-bundle.js";
import { isTicketPurchase } from "@/lib/checkoutDestination";
import {
  createLatePaymentRefundRequest,
  createTicketCommissionsForPaidOrders,
  isCancelledTicketOrder,
  lockTicketOrderEvents,
} from "@/modules/ambassadors/index.js";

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
  const orders = await findPesapalOrders(trackingId, merchantReference);
  if (!orders.length) return { settled: false, reason: "Order not found" };
  const ticketPurchase = orders.some((order) => isTicketPurchase(order.orderItems));
  const providerResult = await getPesapalTransactionStatus(trackingId);
  const providerStatus = normalizePesapalStatus(providerResult);
  if (providerStatus !== PAYMENT_RESULT.COMPLETED) return { settled: false, statusCode: String(providerResult.status_code ?? providerResult.statusCode ?? ""), providerStatus, providerResult, ticketPurchase };

  const expectedAmount = orders.reduce((sum, order) => sum + Number(order.total), 0);
  const receivedAmount = getPesapalAmount(providerResult);
  if (!amountsMatch(expectedAmount, receivedAmount)) {
    log.error({ trackingId, expectedAmount, receivedAmount }, "Pesapal amount mismatch");
    return { settled: false, reason: "Amount mismatch", providerResult };
  }

  const result = await runPaymentTransaction(async (tx) => {
    const pendingOrders = await tx.order.findMany({
      where: { id: { in: orders.map(({ id }) => id) }, isPaid: false },
      include: {
        orderItems: {
          include: {
            bundles: true,
            product: { include: { event: { select: { id: true, status: true } } } },
          },
        },
        store: { select: { userId: true } },
        refunds: true,
      },
    });
    if (!pendingOrders.length) {
      return { alreadyPaid: true, orderIds: [], ticketPurchase };
    }

    // Only the callback that claims an unpaid order may credit its seller or
    // reserve inventory. Concurrent/retried callbacks must not repeat either.
    const eventStatuses = await lockTicketOrderEvents(tx, pendingOrders);
    const claimedOrders = [];
    const now = new Date();
    for (const order of [...pendingOrders].sort((a, b) => a.id.localeCompare(b.id))) {
      const lateCancelledPayment = isCancelledTicketOrder(order, eventStatuses);
      const claim = await tx.order.updateMany({
        where: { id: order.id, isPaid: false },
        data: {
          isPaid: true,
          status: lateCancelledPayment ? "REQUIRES_REVIEW" : paidOrderStatus(order.status),
          paymentExpiresAt: null,
          generatedAt: now,
        },
      });
      if (!claim.count) continue;
      claimedOrders.push({ ...order, lateCancelledPayment });
      if (lateCancelledPayment) await createLatePaymentRefundRequest(tx, order);
    }
    if (!claimedOrders.length) return { alreadyPaid: true, orderIds: [], ticketPurchase };
    const fulfillableOrders = claimedOrders.filter((order) => !order.lateCancelledPayment);
    const lateCancelledOrderIds = claimedOrders.filter((order) => order.lateCancelledPayment).map((order) => order.id);

    const quantities = new Map();
    for (const order of fulfillableOrders) for (const item of order.orderItems) quantities.set(item.productId, (quantities.get(item.productId) || 0) + getOrderItemIssuedQuantity(item));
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
    if (!capacityExceeded && !await reserveTicketTierInventory(tx, fulfillableOrders)) capacityExceeded = true;

    for (const order of fulfillableOrders) {
      if (capacityExceeded) await tx.order.update({ where: { id: order.id }, data: { status: "REQUIRES_REVIEW" } });
      if (!capacityExceeded) {
        const bundleIds = order.orderItems.flatMap((item) => (item.bundles || []).map((bundle) => bundle.id));
        if (bundleIds.length) await tx.orderBundle.updateMany({ where: { id: { in: bundleIds }, status: "PENDING" }, data: { status: "PAID" } });
      }
      if (order.store?.userId) {
        const net = getSellerNetAmount(order);
        await tx.vendorBalance.upsert({ where: { userId: order.store.userId }, create: { userId: order.store.userId, balance: net, heldAmount: 0 }, update: { balance: { increment: net } } });
        await recordOrderEarnings(tx, order);
      }
      for (const item of order.orderItems) if (!capacityExceeded && listingKinds.get(item.productId) === LISTING_KIND.EVENT) await tx.product.update({ where: { id: item.productId }, data: { ticketsSold: { increment: getOrderItemIssuedQuantity(item) } } });
    }
    await createTicketCommissionsForPaidOrders(tx, fulfillableOrders.map((order) => order.id), now);
    return { capacityExceeded, orderIds: fulfillableOrders.map((order) => order.id), lateCancelledOrderIds, ticketPurchase };
  });

  let fulfillmentPending = false;
  if (!result.capacityExceeded && result.orderIds?.length) {
    try { await queueOrderFulfillment(result.orderIds); }
    catch (error) { fulfillmentPending = true; log.error({ err: error, trackingId, orderIds: result.orderIds }, "Pesapal fulfillment queue failed"); }
  }
  return { settled: true, ...result, latePaymentNeedsReview: Boolean(result.lateCancelledOrderIds?.length), fulfillmentPending, providerResult };
}
