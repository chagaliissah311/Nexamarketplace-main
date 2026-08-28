import { describe, expect, it } from "vitest";
import { assertOrderTransition, canTransitionOrder, paidOrderStatus } from "../../modules/orders/domain/order-status.js";

describe("order state policy", () => {
  it("maps successful payment to the correct workflow status", () => {
    expect(paidOrderStatus("ORDER_PLACED")).toBe("CONFIRMED");
    expect(paidOrderStatus("BOOKING_REQUESTED")).toBe("VIEWING_SCHEDULED");
    expect(paidOrderStatus("REQUIRES_REVIEW")).toBe("CONFIRMED");
  });

  it("rejects impossible terminal-state transitions", () => {
    expect(canTransitionOrder("COMPLETED", "ORDER_PLACED")).toBe(false);
    expect(() => assertOrderTransition("COMPLETED", "ORDER_PLACED")).toThrow(/Invalid order transition/);
  });
});
