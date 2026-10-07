import { describe, expect, it } from "vitest";
import { getPesapalAmount, normalizePesapalStatus, PAYMENT_RESULT } from "../../modules/payments/payment-state.js";

describe("Pesapal payment state", () => {
  it("recognizes completed status descriptions and alternate amount fields", () => {
    const response = {
      payment_status_description: "Completed",
      transaction_amount: "1250.00",
    };

    expect(normalizePesapalStatus(response)).toBe(PAYMENT_RESULT.COMPLETED);
    expect(getPesapalAmount(response)).toBe("1250.00");
  });
});