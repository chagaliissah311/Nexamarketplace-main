import { createPayHeroLipwaUrl, initiatePayHeroPayment } from "@/lib/payhero";
import { findPayHeroCheckoutOrders, findPesapalCheckoutUser, savePayHeroCheckout } from "./payments.repository.js";

export async function createPayHeroCheckout({ userId, orderIds, paymentPhone = "", origin }) {
  const ids = [...new Set((orderIds || []).filter((id) => typeof id === "string" && id.trim()).map((id) => id.trim()))];
  if (!ids.length || ids.length > 20) throw new Error("Provide between 1 and 20 order IDs");
  const orders = await findPayHeroCheckoutOrders(userId, ids);
  if (orders.length !== ids.length) throw new Error("One or more orders are not available for PayHero payment");
  const amount = orders.reduce((sum, order) => sum + Number(order.total), 0);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("Invalid payment amount");
  const reference = `NEXA-${orders[0].id}-${Date.now()}`;
  const user = await findPesapalCheckoutUser(userId);
  const callbackUrl = process.env.PAYHERO_CALLBACK_URL?.trim() || `${origin}/api/payhero/callback`;
  const failureUrl = `${origin}/orders?payment=failed`;
  const provider = await initiatePayHeroPayment({ amount, phone: paymentPhone, reference, callbackUrl, customerName: user?.email });
  const redirectUrl = provider
    ? `${origin}/orders?payment=processing&reference=${encodeURIComponent(provider.reference)}`
    : createPayHeroLipwaUrl({ amount, phone: paymentPhone, reference, callbackUrl, failureUrl });
  await savePayHeroCheckout(userId, ids, { payheroReference: provider?.reference || reference, paymentRedirectUrl: redirectUrl, paymentInitiatedAt: new Date(), paymentExpiresAt: new Date(Date.now() + 15 * 60 * 1000) });
  return { redirectUrl, reference: provider?.reference || reference, method: provider ? "STK" : "LIPWA" };
}