import prisma from "@/lib/prisma";
import { getPesapalConfig, submitPesapalOrder } from "@/lib/pesapal";

export async function createPesapalCheckout({ userId, orderIds, paymentPhone = "", origin }) {
  const uniqueOrderIds = Array.isArray(orderIds)
    ? [...new Set(orderIds.filter((id) => typeof id === "string" && id.trim()).map((id) => id.trim()))]
    : [];
  if (uniqueOrderIds.length === 0 || uniqueOrderIds.length > 20) {
    throw new Error("Provide between 1 and 20 order IDs");
  }

  const orders = await prisma.order.findMany({
    where: { id: { in: uniqueOrderIds }, userId, paymentMethod: "PESAPAL", isPaid: false },
    select: { id: true, total: true },
  });
  if (orders.length !== uniqueOrderIds.length) {
    throw new Error("One or more orders are not available for Pesapal payment");
  }

  const amount = orders.reduce((sum, order) => sum + Number(order.total), 0);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("Invalid payment amount");

  const { ipnId } = getPesapalConfig();
  const callbackUrl = process.env.PESAPAL_CALLBACK_URL?.trim() || `${origin}/api/pesapal/callback`;
  const cancellationUrl = process.env.PESAPAL_CANCEL_URL?.trim() || `${origin}/orders?payment=cancelled`;
  const merchantReference = `NEXA-${orders[0].id}-${Date.now()}`;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });

  const result = await submitPesapalOrder({
    id: merchantReference,
    currency: process.env.PESAPAL_CURRENCY?.trim() || "KES",
    amount: Number(amount.toFixed(2)),
    description: `NexaAfriqa order ${orders[0].id}`,
    callback_url: callbackUrl,
    cancellation_url: cancellationUrl,
    notification_id: ipnId,
    billing_address: { email_address: user?.email || "", phone_number: paymentPhone || undefined },
  });

  if (!result.order_tracking_id || !result.redirect_url) {
    throw new Error("Pesapal did not return a payment redirect URL");
  }

  await prisma.order.updateMany({
    where: { id: { in: uniqueOrderIds }, userId, isPaid: false },
    data: {
      pesapalTrackingId: String(result.order_tracking_id),
      pesapalMerchantReference: merchantReference,
      paymentRedirectUrl: String(result.redirect_url),
      paymentInitiatedAt: new Date(),
      paymentExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
    },
  });

  return { redirectUrl: result.redirect_url, trackingId: result.order_tracking_id };
}
