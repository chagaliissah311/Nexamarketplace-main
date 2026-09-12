import { applyOrderReconciliation, findOrderForReconciliation, findOrdersForReconciliation } from "./payments.repository.js";
import { findPendingMpesaOrders, settleVerifiedMpesaOrder } from "./payments.repository.js";
import { verifyStkPayment } from "@/lib/mpesaStkQuery";
import { queueOrderFulfillment } from "@/modules/orders/order-fulfillment.js";

export const RECONCILIATION_ACTIONS = ["MARK_PAID", "CANCEL", "REFUND", "FLAG"];

export async function listPaymentReconciliation({ status, limit = 50 } = {}) {
  const resolvedLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const [orders, total] = await findOrdersForReconciliation(status ? String(status).toUpperCase() : undefined, resolvedLimit);
  return { orders, total, limit: resolvedLimit };
}

export async function reconcilePaymentOrder({ orderId, action, receipt, reason }) {
  if (!RECONCILIATION_ACTIONS.includes(action)) throw new Error("INVALID_RECONCILIATION_ACTION");
  const order = await findOrderForReconciliation(orderId);
  if (!order) return null;

  const updateData = { updatedAt: new Date() };
  let refundReason;
  if (action === "MARK_PAID") {
    Object.assign(updateData, {
      status: "CONFIRMED", isPaid: true, paymentMethod: "MPESA", mpesaReceipt: receipt || order.mpesaReceipt,
      mpesaCallbackProcessedAt: new Date(), generatedAt: new Date(), mpesaAmountMismatch: null,
    });
  } else if (action === "CANCEL") updateData.status = "CANCELLED";
  else if (action === "FLAG") updateData.status = "REQUIRES_REVIEW";
  else {
    updateData.status = "REFUNDED";
    const pending = order.refunds.some((refund) => ["PENDING", "PROCESSING"].includes(refund.status));
    if (!pending) refundReason = reason || "Admin reconciliation refund";
  }

  const updatedOrder = await applyOrderReconciliation(order, updateData, refundReason);
  if (action === "MARK_PAID") await queueOrderFulfillment(updatedOrder.id);
  return { order: updatedOrder, previousStatus: order.status };
}

export async function reconcilePendingMpesaOrdersForUser(userId) {
  const orders = await findPendingMpesaOrders(userId);
  const results = await Promise.allSettled(orders.map(async (order) => {
    const verification = await verifyStkPayment(order.checkoutRequestId);
    if (!verification.verified) return null;
    const items = verification.result?.CallbackMetadata?.Item || [];
    const receipt = items.find((item) => item.Name === "MpesaReceiptNumber")?.Value;
    const phone = items.find((item) => item.Name === "PhoneNumber")?.Value;
    const settled = await settleVerifiedMpesaOrder(order.id, { receipt, phone });
    if (settled) await queueOrderFulfillment(order.id);
    return settled;
  }));
  return results.filter((result) => result.status === "fulfilled" && result.value).map((result) => result.value);
}
