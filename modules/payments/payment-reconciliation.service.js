import { applyOrderReconciliation, findOrderForReconciliation, findOrdersForReconciliation } from "./payments.repository.js";
import { findPendingMpesaOrders, settleVerifiedMpesaOrder } from "./payments.repository.js";
import { verifyStkPayment } from "@/lib/mpesaStkQuery";
import { queueOrderFulfillment } from "@/modules/orders";
import { isCancelledTicketOrder } from "@/modules/ambassadors/index.js";

export const RECONCILIATION_ACTIONS = ["MARK_PAID", "CANCEL", "REFUND", "FLAG"];

export async function listPaymentReconciliation({ status, limit = 50 } = {}) {
  const resolvedLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const [orders, total] = await findOrdersForReconciliation(status ? String(status).toUpperCase() : undefined, resolvedLimit);
  return { orders, total, limit: resolvedLimit };
}

export async function reconcilePaymentOrder({ orderId, action, receipt, reason, actorId }) {
  if (!RECONCILIATION_ACTIONS.includes(action)) throw new Error("INVALID_RECONCILIATION_ACTION");
  const order = await findOrderForReconciliation(orderId);
  if (!order) return null;

  const updateData = { updatedAt: new Date() };
  let refundReason;
  if (action === "MARK_PAID") {
    const lateCancelledPayment = isCancelledTicketOrder(order);
    Object.assign(updateData, {
      status: lateCancelledPayment ? "REQUIRES_REVIEW" : "CONFIRMED",
      isPaid: true,
      paymentMethod: "MPESA",
      mpesaReceipt: receipt || order.mpesaReceipt,
      mpesaCallbackProcessedAt: new Date(),
      generatedAt: new Date(),
      mpesaAmountMismatch: null,
    });
    if (lateCancelledPayment) {
      const pendingRefund = order.refunds.some((refund) => ["PENDING", "PROCESSING", "PROCESSED"].includes(refund.status));
      if (!pendingRefund) refundReason = "Payment confirmed after ticket order or event cancellation; manual review required";
    }
  } else if (action === "CANCEL") {
    updateData.status = "CANCELLED";
    if (order.isPaid && !order.refunds.some((refund) => ["PENDING", "PROCESSING", "PROCESSED"].includes(refund.status))) {
      refundReason = reason || "Admin reconciliation cancellation";
    }
  }
  else if (action === "FLAG") updateData.status = "REQUIRES_REVIEW";
  else {
    updateData.status = "REFUNDED";
    const pending = order.refunds.some((refund) => ["PENDING", "PROCESSING"].includes(refund.status));
    if (!pending) refundReason = reason || "Admin reconciliation refund";
  }

  const updatedOrder = await applyOrderReconciliation(order, updateData, refundReason, actorId);
  if (action === "MARK_PAID" && updatedOrder.status !== "REQUIRES_REVIEW") await queueOrderFulfillment(updatedOrder.id);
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
    if (settled && !settled.lateCancelledPayment) await queueOrderFulfillment(order.id);
    return settled;
  }));
  return results.filter((result) => result.status === "fulfilled" && result.value).map((result) => result.value);
}
