import { classifyListing, LISTING_KIND } from "@/modules/catalog/index.js";
import { paidOrderStatus } from "@/modules/orders/index.js";
import { getPesapalTransactionStatus } from "@/lib/pesapal";
import logger from "@/lib/logger";
import { amountsMatch, normalizePesapalStatus, PAYMENT_RESULT } from "./payment-state.js";
import { findOrdersForEntitlements, findPesapalOrders, runPaymentTransaction } from "./payments.repository.js";

const log = logger.child({ module: "payments.pesapal" });

export async function settlePesapalPayment(trackingId) {
  if (!trackingId) return { settled: false, reason: "Tracking ID is required" };
  const providerResult = await getPesapalTransactionStatus(trackingId);
  const providerStatus = normalizePesapalStatus(providerResult);
  if (providerStatus !== PAYMENT_RESULT.COMPLETED) return { settled: false, statusCode: String(providerResult.status_code ?? providerResult.statusCode ?? ""), providerStatus, providerResult };

  const orders = await findPesapalOrders(trackingId);
  if (!orders.length) return { settled: false, reason: "Order not found", providerResult };
  const expectedAmount = orders.reduce((sum, order) => sum + Number(order.total), 0);
  if (!amountsMatch(expectedAmount, providerResult.amount)) {
    log.error({ trackingId, expectedAmount, receivedAmount: providerResult.amount }, "Pesapal amount mismatch");
    return { settled: false, reason: "Amount mismatch", providerResult };
  }

  const result = await runPaymentTransaction(async (tx) => {
    const pendingOrders = await tx.order.findMany({
      where: { id: { in: orders.map(({ id }) => id) }, isPaid: false },
      include: { orderItems: { include: { product: true } }, store: { select: { userId: true } } },
    });
    if (!pendingOrders.length) {
      await tx.order.updateMany({ where: { id: { in: orders.map(({ id }) => id) }, isPaid: true, status: "REQUIRES_REVIEW" }, data: { status: "CONFIRMED", paymentExpiresAt: null } });
      return { alreadyPaid: true, orderIds: orders.map(({ id }) => id) };
    }

    const quantities = new Map();
    for (const order of pendingOrders) for (const item of order.orderItems) quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity);
    const listingKinds = new Map();
    for (const productId of [...quantities.keys()].sort()) {
      const rows = await tx.$queryRaw`SELECT "type", "category", "isCustomService", "ticketsSold", "maxCapacity" FROM "Product" WHERE "id" = ${productId} FOR UPDATE`;
      const product = rows[0];
      const kind = classifyListing(product);
      listingKinds.set(productId, kind);
      const capacityLimited = kind === LISTING_KIND.EVENT && Number(product?.maxCapacity) > 0;
      if (capacityLimited && Number(product.ticketsSold || 0) + quantities.get(productId) > Number(product.maxCapacity)) {
        await tx.order.updateMany({ where: { id: { in: pendingOrders.map(({ id }) => id) } }, data: { status: "REQUIRES_REVIEW" } });
        return { capacityExceeded: true, orderIds: pendingOrders.map(({ id }) => id) };
      }
    }

    const now = new Date();
    for (const order of pendingOrders) {
      await tx.order.update({ where: { id: order.id }, data: { isPaid: true, status: paidOrderStatus(order.status), paymentExpiresAt: null, generatedAt: now } });
      if (order.store?.userId) await tx.vendorBalance.upsert({ where: { userId: order.store.userId }, create: { userId: order.store.userId, balance: order.total, heldAmount: 0 }, update: { balance: { increment: order.total } } });
      for (const item of order.orderItems) if (listingKinds.get(item.productId) === LISTING_KIND.EVENT) await tx.product.update({ where: { id: item.productId }, data: { ticketsSold: { increment: item.quantity } } });
      if (order.marketingCampaign) await tx.eventCampaign.updateMany({ where: { campaign: order.marketingCampaign, event: { storeId: order.storeId } }, data: { conversions: { increment: 1 }, revenue: { increment: order.total } } });
    }

    return { orderIds: pendingOrders.map(({ id }) => id) };
  });

  // Payment settlement must commit independently of slower ticket/QR/email work.
  // Entitlement creation is idempotent, so callbacks and reconciliation can retry it safely.
  const entitlementErrors = [];
  if (!result.capacityExceeded) {
    const paidOrders = await findOrdersForEntitlements(result.orderIds || orders.map(({ id }) => id));
    const { createPurchaseEntitlements } = await import("@/modules/entertainment/index.js");
    for (const order of paidOrders) {
      for (const item of order.orderItems) {
        if (!item.product) continue;
        try {
          await createPurchaseEntitlements({
            userId: order.userId,
            orderId: order.id,
            product: item.product,
            quantity: item.quantity,
            ticketTierId: item.ticketTierId,
            attendeeData: item.attendeeData,
          });
        } catch (error) {
          entitlementErrors.push({ orderId: order.id, productId: item.productId });
          log.error({ err: error, trackingId, orderId: order.id, productId: item.productId }, "Paid order entitlement creation failed");
        }
      }
    }
  }

  return { settled: !result.capacityExceeded, ...result, entitlementPending: entitlementErrors.length > 0, providerResult };
}
