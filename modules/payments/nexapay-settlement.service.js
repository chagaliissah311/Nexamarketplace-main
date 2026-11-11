import { failNexaPayOrdersByReferences, findNexaPayOrdersByReferences, settleVerifiedMpesaOrder } from "./payments.repository.js";
import { queueOrderFulfillment } from "@/modules/orders";
import { settleMpesaContribution } from "@/lib/mpesaContributionSettlement";
import { handleVotePaymentFailure, handleVotePaymentSuccess } from "@/modules/voting";
import { settleNexaPayFundraisingDonation } from "@/modules/fundraising";
import { failServiceBookingPaymentCallback, settleServiceBookingPaymentCallback } from "@/modules/service-bookings";
import { settleMpesaStayPayment } from "@/modules/stays";

function readNexaPayEvent(payload) {
  const data = payload?.data;
  return {
    event: payload?.event,
    checkoutRequestId: typeof data?.checkoutRequestId === "string" ? data.checkoutRequestId : "",
    accountReference: typeof data?.accountReference === "string" ? data.accountReference : "",
    status: String(data?.status || "").toLowerCase(),
    amount: data?.amount,
    receipt: data?.mpesaReceiptNumber,
    phone: data?.phoneNumber,
  };
}

export async function settleNexaPayOrderWebhook(payload) {
  const event = readNexaPayEvent(payload);
  const completed = event.event === "payment.completed" && event.status === "completed";
  const failed = event.event === "payment.failed" && ["failed", "cancelled"].includes(event.status);
  if (!event.checkoutRequestId || !event.accountReference) {
    return { handled: false, reason: "PAYMENT_REFERENCE_MISSING" };
  }
  if (!completed && !failed && ["payment.completed", "payment.failed"].includes(event.event)) {
    return { handled: false, reason: "PAYMENT_EVENT_STATUS_MISMATCH" };
  }
  if (!completed && !failed) return { handled: true, settled: false, status: event.status || "pending" };

  const orderReferences = {
    accountReference: event.accountReference,
    checkoutRequestId: event.checkoutRequestId,
  };
  const orders = await findNexaPayOrdersByReferences(orderReferences);
  if (orders.length) {
    if (orders.some((order) => order.checkoutRequestId !== event.checkoutRequestId)) {
      return { handled: false, reason: "PAYMENT_REFERENCE_MISMATCH" };
    }
    if (failed) {
      await failNexaPayOrdersByReferences(orderReferences);
      return { handled: true, settled: false, status: "failed" };
    }
    const expectedAmount = orders.reduce((sum, order) => sum + Number(order.total), 0);
    const receivedAmount = Number(event.amount);
    if (!Number.isFinite(receivedAmount) || Math.abs(receivedAmount - expectedAmount) > 0.01) {
      return { handled: true, settled: false, amountMismatch: true };
    }
    if (!event.receipt || !event.checkoutRequestId) {
      return { handled: true, settled: false, reason: "PAYMENT_DETAILS_MISSING" };
    }

    const settled = [];
    for (const order of orders) {
      const result = await settleVerifiedMpesaOrder(order.id, {
        paymentMethod: "NEXAPAY",
        nexaPayReference: event.accountReference,
        checkoutRequestId: event.checkoutRequestId,
        receipt: String(event.receipt),
        phone: event.phone ? String(event.phone) : undefined,
      });
      if (result?.order?.isPaid || result?.lateCancelledPayment) settled.push(order.id);
    }
    if (settled.length) await queueOrderFulfillment(settled);
    return { handled: true, settled: settled.length > 0, orderIds: settled };
  }

  if (event.accountReference.startsWith("STAY-") && event.checkoutRequestId) {
    const result = await settleMpesaStayPayment(event.checkoutRequestId, null, {
      verifyPayment: async () => ({
        verified: completed,
        status: failed ? "FAILED" : completed ? "SUCCEEDED" : "PENDING",
        amount: event.amount,
      }),
    });
    return result || { handled: false, reason: "STAY_NOT_FOUND" };
  }
  if (event.accountReference.startsWith("SBP-NX-")) {
    if (failed) {
      const result = await failServiceBookingPaymentCallback([event.accountReference]);
      return result.count ? { handled: true, settled: false, status: "failed" } : { handled: false, reason: "SERVICE_PAYMENT_NOT_FOUND" };
    }
    const result = await settleServiceBookingPaymentCallback(
      [event.accountReference],
      event.amount,
      event.receipt,
      event.phone,
    );
    return result?.notFound ? { handled: false, reason: "SERVICE_PAYMENT_NOT_FOUND" } : { handled: true, ...result };
  }
  if (event.accountReference.startsWith("FUND-")) {
    return settleNexaPayFundraisingDonation({
      checkoutRequestId: event.checkoutRequestId,
      amountKes: event.amount,
      receipt: event.receipt,
      status: failed ? "failed" : "completed",
    });
  }
  if (event.accountReference.startsWith("STUDY-") && event.checkoutRequestId) {
    const result = await settleMpesaContribution(event.checkoutRequestId, event.amount, event.receipt, event.phone);
    return result.reason === "Contribution order not found"
      ? { handled: false, reason: "CONTRIBUTION_ORDER_NOT_FOUND" }
      : { handled: true, ...result };
  }
  if (event.accountReference.startsWith("VOTE-") && event.checkoutRequestId) {
    if (failed) {
      const result = await handleVotePaymentFailure({ checkoutRequestId: event.checkoutRequestId, reason: "NEXAPAY_PAYMENT_FAILED" });
      return result.success ? { handled: true, settled: false, status: "failed" } : { handled: false, reason: "VOTE_NOT_FOUND" };
    }
    const result = await handleVotePaymentSuccess({
      checkoutRequestId: event.checkoutRequestId,
      mpesaReceipt: event.receipt,
      callbackAmount: event.amount,
      callbackPhone: event.phone,
      gatewayResponse: payload,
    });
    return result.success ? { handled: true, ...result } : { handled: false, reason: result.reason };
  }
  return { handled: false, reason: "PAYMENT_REFERENCE_NOT_FOUND" };
}
