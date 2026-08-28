import { describe, expect, it } from "vitest";
import { amountsMatch, normalizePesapalStatus, PAYMENT_RESULT } from "../../modules/payments/payment-state.js";

describe("payment state policy", () => {
  it("normalizes provider statuses", () => {
    expect(normalizePesapalStatus({ status_code: 1 })).toBe(PAYMENT_RESULT.COMPLETED);
    expect(normalizePesapalStatus({ status_code: 2 })).toBe(PAYMENT_RESULT.FAILED);
    expect(normalizePesapalStatus({ status_code: 0 })).toBe(PAYMENT_RESULT.PENDING);
  });

  it("requires the received amount to match", () => {
    expect(amountsMatch(200, "200.00")).toBe(true);
    expect(amountsMatch(200, 199)).toBe(false);
    expect(amountsMatch(200, undefined)).toBe(false);
  });
});
