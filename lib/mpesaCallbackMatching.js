export function normalizeMpesaCheckoutId(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

export function selectCallbackOrderCandidates(orders, checkoutId, callbackAmount, now = new Date()) {
  const candidateOrders = Array.isArray(orders) ? orders : [];
  const normalizedCheckoutId = normalizeMpesaCheckoutId(checkoutId);
  const normalizedCallbackAmount = callbackAmount;
  const resolvedNow = now;

  if (normalizedCheckoutId) {
    const checkoutMatches = candidateOrders.filter((order) => normalizeMpesaCheckoutId(order?.checkoutRequestId) === normalizedCheckoutId);
    if (checkoutMatches.length > 0) {
      return checkoutMatches;
    }
  }

  const callbackAmountNumber = Number(normalizedCallbackAmount);
  const amountMatches = candidateOrders.filter((order) => {
    if (order?.isPaid) return false;
    if (order?.paymentMethod && order.paymentMethod !== "MPESA") return false;

    const orderTotal = Number(order?.total);
    return Number.isFinite(orderTotal) && Number.isFinite(callbackAmountNumber) && Math.abs(orderTotal - callbackAmountNumber) <= 0.01;
  });

  if (amountMatches.length === 0) {
    return [];
  }

  const windowMs = 7 * 24 * 60 * 60 * 1000;
  const recentMatches = amountMatches.filter((order) => {
    const createdAt = order?.createdAt ? new Date(order.createdAt) : null;
    if (!createdAt || Number.isNaN(createdAt.getTime())) return false;
    const ageMs = resolvedNow.getTime() - createdAt.getTime();
    return ageMs >= 0 && ageMs <= windowMs;
  });

  const prioritized = (recentMatches.length > 0 ? recentMatches : amountMatches)
    .slice()
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

  return prioritized.slice(0, 1);
}
