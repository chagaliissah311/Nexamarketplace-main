import { getPayHeroTransactionStatus } from "@/lib/payhero";
import { findPayHeroOrdersByReferences, findPendingPayHeroOrders, settleVerifiedPayHeroOrders } from "./payments.repository.js";
import { queueOrderFulfillment } from "@/modules/orders";

const SUCCESS_STATUSES = new Set(["SUCCESS", "SUCCESSFUL", "COMPLETED"]);

function readPayHeroResult(payload) {
  const result = payload?.response || payload?.data || payload || {};
  return {
    externalReference: result.ExternalReference || result.external_reference,
    providerReference: result.reference || result.Reference,
    status: String(result.Status || result.status || "").toUpperCase(),
    amount: result.Amount ?? result.amount,
    receipt: result.MpesaReceiptNumber || result.provider_reference || result.ProviderReference,
    phone: result.Phone || result.phone_number,
  };
}

export async function settlePayHeroOrders(references) {
  const values = [...new Set((Array.isArray(references) ? references : [references]).filter((value) => typeof value === "string" && value))];
  if (!values.length) return { settled: false, alreadyPaid: true, orderIds: [] };

  const orders = await findPayHeroOrdersByReferences(values);
  if (!orders.length) return { settled: false, alreadyPaid: true, orderIds: [] };
  const providerReference = orders.find((order) => order.payheroReference)?.payheroReference;
  if (!providerReference) return { settled: false, status: "PENDING", orderIds: orders.map((order) => order.id) };

  let payload;
  try {
    payload = await getPayHeroTransactionStatus(providerReference);
  } catch (error) {
    if (error.status === 404) return { settled: false, status: "PENDING", orderIds: orders.map((order) => order.id) };
    throw error;
  }

  const payment = readPayHeroResult(payload);
  const expectedMerchantReference = orders.find((order) => order.payheroMerchantReference)?.payheroMerchantReference;
  if (expectedMerchantReference && payment.externalReference !== expectedMerchantReference) {
    return { settled: false, reason: "PAYMENT_REFERENCE_MISMATCH", orderIds: orders.map((order) => order.id) };
  }
  if (payment.providerReference && payment.providerReference !== providerReference) {
    return { settled: false, reason: "PAYMENT_REFERENCE_MISMATCH", orderIds: orders.map((order) => order.id) };
  }
  if (!SUCCESS_STATUSES.has(payment.status)) {
    return { settled: false, status: payment.status || "PENDING", orderIds: orders.map((order) => order.id) };
  }

  const amount = Number(payment.amount);
  if (!Number.isFinite(amount)) return { settled: false, reason: "PAYMENT_AMOUNT_MISSING", orderIds: orders.map((order) => order.id) };
  return settleVerifiedPayHeroOrders([
    ...values,
    providerReference,
    payment.externalReference,
    payment.providerReference,
  ], amount, payment.receipt, payment.phone);
}

export async function reconcilePendingPayHeroOrdersForUser(userId) {
  const payments = await findPendingPayHeroOrders(userId);
  const results = await Promise.allSettled(payments.map(async ({ payheroReference, payheroMerchantReference }) => {
    const result = await settlePayHeroOrders([payheroReference, payheroMerchantReference].filter(Boolean));
    if ((result.settled || result.alreadyPaid) && result.orderIds?.length && !result.capacityExceeded) {
      await queueOrderFulfillment(result.orderIds);
    }
    return result;
  }));
  return results.filter((result) => result.status === "fulfilled" && result.value.settled).map((result) => result.value);
}
