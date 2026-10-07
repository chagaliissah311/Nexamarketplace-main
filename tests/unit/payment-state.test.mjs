import { describe, expect, it } from "vitest";
import { amountsMatch, PAYMENT_RESULT } from "../../modules/payments/payment-state.js";

describe("payment state policy", () => {

  it("requires the received amount to match", () => {
    expect(amountsMatch(200, "200.00")).toBe(true);
    expect(amountsMatch(200, 199)).toBe(false);
    expect(amountsMatch(200, undefined)).toBe(false);
  });
});
