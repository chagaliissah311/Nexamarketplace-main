export const PAYMENT_RESULT = Object.freeze({ COMPLETED: "COMPLETED", FAILED: "FAILED", PENDING: "PENDING", INVALID: "INVALID" });

export function normalizePesapalStatus(providerResult) {
  const code = String(providerResult?.status_code ?? providerResult?.statusCode ?? providerResult?.StatusCode ?? "").trim();
  const description = String(
    providerResult?.payment_status_description ??
    providerResult?.paymentStatusDescription ??
    providerResult?.status_description ??
    providerResult?.statusDescription ??
    ""
  ).trim().toUpperCase();
  if (code === "1" || ["COMPLETED", "COMPLETE", "PAID", "SUCCESS", "SUCCESSFUL"].includes(description)) return PAYMENT_RESULT.COMPLETED;
  if (code === "2" || ["FAILED", "FAILURE", "CANCELLED", "CANCELED"].includes(description)) return PAYMENT_RESULT.FAILED;
  if (code === "3" || ["INVALID", "INVALIDATED"].includes(description)) return PAYMENT_RESULT.INVALID;
  return PAYMENT_RESULT.PENDING;
}

export function amountsMatch(expected, received, tolerance = 0.01) {
  const actual = Number(received);
  return Number.isFinite(actual) && Math.abs(Number(expected) - actual) <= tolerance;
}

export function getPesapalAmount(providerResult) {
  return providerResult?.amount ?? providerResult?.Amount ?? providerResult?.transaction_amount ?? providerResult?.transactionAmount;
}
