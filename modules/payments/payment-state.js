export const PAYMENT_RESULT = Object.freeze({ COMPLETED: "COMPLETED", FAILED: "FAILED", PENDING: "PENDING", INVALID: "INVALID" });

export function amountsMatch(expected, received, tolerance = 0.01) {
  const actual = Number(received);
  return Number.isFinite(actual) && Math.abs(Number(expected) - actual) <= tolerance;
}
