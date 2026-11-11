import { randomUUID } from "node:crypto";
import { initiateNexaPayStkPush } from "@/lib/nexaPay";
import {
  findNexaPayCheckoutOrders,
  saveNexaPayCheckout,
} from "./payments.repository.js";

export async function createNexaPayCheckout({ userId = null, guestCheckoutId = null, orderIds, paymentPhone = "", origin }) {
  if (Boolean(userId) === Boolean(guestCheckoutId)) throw new Error("A valid checkout owner is required");
  const ids = [...new Set((orderIds || []).filter((id) => typeof id === "string" && id.trim()).map((id) => id.trim()))];
  if (!ids.length || ids.length > 20) throw new Error("Provide between 1 and 20 order IDs");

  const orders = await findNexaPayCheckoutOrders({ userId, guestCheckoutId }, ids);
  if (orders.length !== ids.length) throw new Error("One or more orders are not available for Nexus Pay payment");
  if (guestCheckoutId && orders.some((order) => !order.orderItems.length || order.orderItems.some((item) =>
    !["IN_PERSON_SESSION", "LIVE_STREAM_EVENT"].includes(item.product?.type)
  ))) throw new Error("Guest checkout is only available for tickets");

  const amount = orders.reduce((sum, order) => sum + Number(order.total), 0);
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error("Nexus Pay requires a whole KES order total");
  if (orders.some((order) => order.nexaPayReference || order.isPaid)) {
    throw new Error("A Nexus Pay attempt already exists for one or more orders. Check order status before retrying.");
  }

  const now = new Date();
  const reference = `NEXA-${randomUUID()}`;
  const claimed = await saveNexaPayCheckout({ userId, guestCheckoutId }, ids, {
    nexaPayReference: reference,
    paymentInitiatedAt: now,
    paymentExpiresAt: new Date(now.getTime() + 30 * 60 * 1000),
  }, { requireUnclaimed: true });
  if (claimed.count !== ids.length) throw new Error("Orders changed while Nexus Pay checkout was being started");

  let provider;
  try {
    provider = await initiateNexaPayStkPush({
      amount,
      phone: paymentPhone,
      accountReference: reference,
      transactionDesc: `NexaAfriqa order ${ids.length > 1 ? "payment" : ids[0]}`,
    });
  } catch (error) {
    if (error.paymentRejected) {
      await saveNexaPayCheckout({ userId, guestCheckoutId }, ids, {
        nexaPayReference: null,
        paymentInitiatedAt: null,
        paymentExpiresAt: null,
      }, { reference });
    }
    throw error;
  }

  const saved = await saveNexaPayCheckout({ userId, guestCheckoutId }, ids, {
    checkoutRequestId: provider.checkoutRequestId,
    paymentPhone: provider.phone,
  }, { reference });
  if (saved.count !== ids.length) {
    const error = new Error("Nexus Pay started, but order details could not be saved. Do not retry; contact support.");
    error.status = 502;
    throw error;
  }

  const statusUrl = new URL(guestCheckoutId ? "/guest/tickets" : "/orders", origin);
  statusUrl.searchParams.set("payment", "processing");
  if (!guestCheckoutId) ids.forEach((id) => statusUrl.searchParams.append("orderId", id));
  return { checkoutRequestId: provider.checkoutRequestId, reference, statusUrl: statusUrl.toString(), method: "STK" };
}
