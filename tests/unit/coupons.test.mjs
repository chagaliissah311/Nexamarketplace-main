import { describe, expect, it } from "vitest";
import { normalizeCouponCode } from "../../modules/coupons/coupons.service.js";

describe("coupon code policy", () => {
  it("normalizes codes consistently", () => expect(normalizeCouponCode(" welcome20 ")).toBe("WELCOME20"));
});
