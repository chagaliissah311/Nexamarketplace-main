import { classifyListing, LISTING_KIND } from "@/modules/catalog/index.js";
import { paidOrderStatus } from "@/modules/orders/index.js";
import { getPesapalTransactionStatus } from "@/lib/pesapal";
import logger from "@/lib/logger";
import { amountsMatch, getPesapalAmount, normalizePesapalStatus, PAYMENT_RESULT } from "./payment-state.js";
import { findPendingPesapalTrackingIds, findPesapalOrders, findPesapalTrackingIdByMerchantReference, runPaymentTransaction } from "./payments.repository.js";
import { getSellerNetAmount, recordOrderEarnings } from "@/modules/earnings";

const log = logger.child({ module: "payments.pesapal" });

export async function reconcilePendingPesapalOrdersForUser(userId) {
  if (!userId) return [];
  const pending = await findPendingPesapalTrackingIds(userId);
  const results = await Promise.allSettled(
    pending.map(({ pesapalTrackingId }) => settlePesapalPayment(pesapalTrackingId))
  );
  results.forEach((result, index) => {
    if (result.status === "rejected") {
      log.warn(
        { err: result.reason, trackingId: pending[index]?.pesapalTrackingId },
        "Pending Pesapal payment reconciliation failed"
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

  const orderIds = orders.map(({ id }) => id);
  const pendingOrders = orders.filter((order) => !order.isPaid);
  const ordersToFulfill = pendingOrders.length ? pendingOrders : orders;
  const pendingOrderIds = new Set();

  const now = new Date();
  if (pendingOrders.length) {
    await runPaymentTransaction(async (tx) => {
      for (const pendingOrder of [...pendingOrders].sort((a, b) => a.id.localeCompare(b.id))) {
        const order = await tx.order.findUnique({
          where: { id: pendingOrder.id },
          include: { store: { select: { userId: true } } },
        });
        const claimed = await tx.order.updateMany({
          where: { id: pendingOrder.id, isPaid: false },
          data: {
            isPaid: true,
            paymentMethod: "PESAPAL",
            paymentExpiresAt: null,
            generatedAt: now,
          },
        });
        if (!claimed.count) continue;
        // Commit the credit with the unpaid-to-paid transition, once per order.
        if (order.store?.userId) await tx.vendorBalance.upsert({
          where: { userId: order.store.userId },
          create: { userId: order.store.userId, balance: getSellerNetAmount(order), heldAmount: 0 },
          update: { balance: { increment: getSellerNetAmount(order) } },
        });
        if (order.store?.userId) await recordOrderEarnings(tx, order);
        pendingOrderIds.add(order.id);
      }
    });
  }

  try {
    await runPaymentTransaction(async (tx) => {
      const settledOrders = await tx.order.findMany({
        where: { id: { in: ordersToFulfill.map(({ id }) => id) }, isPaid: true },
        include: { orderItems: { include: { product: true } }, store: { select: { userId: true } } },
      });
    const quantities = new Map();
    for (const order of settledOrders) {
      if (!pendingOrderIds.has(order.id)) continue;
      for (const item of order.orderItems) quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity);
    }
    const listingKinds = new Map();
    for (const productId of [...quantities.keys()].sort()) {
      const rows = await tx.$queryRaw`SELECT "type", "category", "isCustomService", "ticketsSold", "maxCapacity" FROM "Product" WHERE "id" = ${productId} FOR UPDATE`;
      const product = rows[0];
      const kind = classifyListing(product);
      listingKinds.set(productId, kind);
      const capacityLimited = kind === LISTING_KIND.EVENT && Number(product?.maxCapacity) > 0;
      if (capacityLimited && Number(product.ticketsSold || 0) + quantities.get(productId) > Number(product.maxCapacity)) {
        await tx.order.updateMany({ where: { id: { in: orderIds } }, data: { status: "REQUIRES_REVIEW" } });
        return { capacityExceeded: true, orderIds: pendingOrders.map(({ id }) => id) };
      }
    }

    for (const order of settledOrders) {
      await tx.order.update({ where: { id: order.id }, data: { status: paidOrderStatus(order.status) } });
      for (const item of order.orderItems) if (pendingOrderIds.has(order.id) && listingKinds.get(item.productId) === LISTING_KIND.EVENT) await tx.product.update({ where: { id: item.productId }, data: { ticketsSold: { increment: item.quantity } } });
    }

    for (const order of settledOrders) {
      for (const item of order.orderItems) {
        if (!item.product) continue;
        try {
          await import("@/modules/entertainment/index.js").then(({ createPurchaseEntitlements }) =>
            createPurchaseEntitlements({ userId: order.userId, orderId: order.id, product: item.product, quantity: item.quantity, db: tx })
          );
        } catch (error) {
          // Payment settlement must not roll back because entitlement fulfillment failed.
          log.error({ err: error, orderId: order.id, productId: item.product.id }, "Pesapal entitlement fulfillment failed after payment");
        }
      }
    }
    return { orderIds };
    });
  } catch (error) {
    log.error({ err: error, orderIds }, "Pesapal fulfillment failed after payment confirmation");
  }
  return { settled: true, orderIds, providerResult };
}
