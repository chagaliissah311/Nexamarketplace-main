export const PAYMENT_RESULT = Object.freeze({ COMPLETED: "COMPLETED", FAILED: "FAILED", PENDING: "PENDING", INVALID: "INVALID" });

export function normalizePesapalStatus(providerResult) {
  const code = String(providerResult?.status_code ?? providerResult?.statusCode ?? "");
  if (code === "1") return PAYMENT_RESULT.COMPLETED;
  if (code === "2") return PAYMENT_RESULT.FAILED;
  if (code === "3") return PAYMENT_RESULT.INVALID;
  return PAYMENT_RESULT.PENDING;
}

export function amountsMatch(expected, received, tolerance = 0.01) {
  const actual = Number(received);
  return Number.isFinite(actual) && Math.abs(Number(expected) - actual) <= tolerance;
}
