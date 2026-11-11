import { initiatePayHeroPayment } from "@/lib/payhero";
import {
  claimGuestPayHeroCheckout,
  findPayHeroCheckoutOrders,
  findPesapalCheckoutUser,
  releaseGuestPayHeroCheckout,
  savePayHeroCheckout,
} from "./payments.repository.js";

export async function createPayHeroCheckout({ userId = null, guestCheckoutId = null, orderIds, paymentPhone = "", origin }) {
  if (Boolean(userId) === Boolean(guestCheckoutId)) throw new Error("A valid checkout owner is required");
  const ids = [...new Set((orderIds || []).filter((id) => typeof id === "string" && id.trim()).map((id) => id.trim()))];
  if (!ids.length || ids.length > 20) throw new Error("Provide between 1 and 20 order IDs");
  const owner = { userId, guestCheckoutId };
  const orders = await findPayHeroCheckoutOrders(owner, ids);
  if (orders.length !== ids.length) throw new Error("One or more orders are not available for PayHero payment");
  if (guestCheckoutId && orders.some((order) => !order.orderItems.length || order.orderItems.some((item) =>
    !["IN_PERSON_SESSION", "LIVE_STREAM_EVENT"].includes(item.product?.type)
  ))) throw new Error("Guest checkout is only available for tickets");
  const amount = orders.reduce((sum, order) => sum + Number(order.total), 0);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("Invalid payment amount");
  const reference = `PAYHERO-${orders[0].id}-${Date.now()}`;
  if (guestCheckoutId) {
    const claim = await claimGuestPayHeroCheckout(guestCheckoutId, ids, reference, new Date());
    if (claim.state === "ready") {
      return { redirectUrl: claim.redirectUrl, reference: claim.reference, method: "STK" };
    }
    if (claim.state !== "claimed") {
      const error = new Error(
        claim.state === "pending"
          ? "Guest ticket payment is already being started. Wait for the payment prompt or confirmation."
          : claim.state === "expired"
            ? "This payment attempt could not be confirmed. Contact support before trying again to avoid a duplicate charge."
            : "One or more guest orders are no longer available for payment.",
      );
      error.status = claim.state === "pending" || claim.state === "expired" ? 409 : 400;
      throw error;
    }
  }
  const user = userId ? await findPesapalCheckoutUser(userId) : null;
  const callbackUrl = process.env.PAYHERO_CALLBACK_URL?.trim() || `${origin}/api/payhero/callback`;
  let provider;
  try {
    provider = await initiatePayHeroPayment({
      amount,
      phone: paymentPhone,
      reference,
      callbackUrl,
      customerName: orders[0].guestCheckout?.name || user?.email,
    });
  } catch (error) {
    if (guestCheckoutId && error.paymentRejected) {
      await releaseGuestPayHeroCheckout(guestCheckoutId, ids, reference);
    }
    throw error;
  }
  const query = new URLSearchParams({ payment: "processing", reference: provider.reference });
  if (!guestCheckoutId) ids.forEach((id) => query.append("orderId", id));
  const redirectUrl = `${origin}${guestCheckoutId ? "/guest/tickets" : "/orders"}?${query}`;
  const saved = await savePayHeroCheckout(owner, ids, {
    payheroReference: provider.reference,
    payheroMerchantReference: reference,
    paymentRedirectUrl: redirectUrl,
    paymentInitiatedAt: new Date(),
    paymentExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
  });
  if (saved.count !== ids.length) throw new Error("Orders changed while payment was being started");
  return { redirectUrl, reference: provider.reference, method: "STK" };
}
