import { getPesapalConfig, normalizePesapalBillingAddress, submitPesapalOrder } from '@/lib/pesapal'
import { findPesapalCheckoutOrders, findPesapalCheckoutUser, savePesapalCheckout } from './payments.repository.js'

export async function createPesapalCheckout({ userId, orderIds, paymentPhone = '', origin }) {
  const ids = Array.isArray(orderIds) ? [...new Set(orderIds.filter((id) => typeof id === 'string' && id.trim()).map((id) => id.trim()))] : []
  if (!ids.length || ids.length > 20) throw new Error('Provide between 1 and 20 order IDs')
  const orders = await findPesapalCheckoutOrders(userId, ids)
  if (orders.length !== ids.length) throw new Error('One or more orders are not available for Pesapal payment')
  const amount = orders.reduce((sum, order) => sum + Number(order.total), 0)
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Invalid payment amount')
  const { ipnId } = getPesapalConfig()
  const merchantReference = `NEXA-${orders[0].id}-${Date.now()}`
  const user = await findPesapalCheckoutUser(userId)
  const billingAddress = normalizePesapalBillingAddress({ email: user?.email, phone: paymentPhone })
  const result = await submitPesapalOrder({
    id: merchantReference, currency: process.env.PESAPAL_CURRENCY?.trim() || 'KES', amount: Number(amount.toFixed(2)),
    description: `NexaAfriqa order ${orders[0].id}`, callback_url: process.env.PESAPAL_CALLBACK_URL?.trim() || `${origin}/api/pesapal/callback`,
    cancellation_url: process.env.PESAPAL_CANCEL_URL?.trim() || `${origin}/orders?payment=cancelled`, notification_id: ipnId,
    billing_address: billingAddress,
  })
  if (!result.order_tracking_id || !result.redirect_url) throw new Error('Pesapal did not return a payment redirect URL')
  await savePesapalCheckout(userId, ids, { pesapalTrackingId: String(result.order_tracking_id), pesapalMerchantReference: merchantReference, paymentRedirectUrl: String(result.redirect_url), paymentInitiatedAt: new Date(), paymentExpiresAt: new Date(Date.now() + 15 * 60 * 1000) })
  return { redirectUrl: result.redirect_url, trackingId: result.order_tracking_id }
}
