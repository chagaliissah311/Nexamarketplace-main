import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("../../modules/coupons/coupons.repository.js", () => ({ findCoupon: vi.fn(), findActiveMembership: vi.fn(), findPreviousOrder: vi.fn(), findCoupons: vi.fn(), insertCoupon: vi.fn(), removeCoupon: vi.fn() }));
import { findCoupon, findActiveMembership, insertCoupon } from "../../modules/coupons/coupons.repository.js";
import { createCoupon, validateCoupon, normalizeCouponCode } from "../../modules/coupons/coupons.service.js";

describe("coupon code policy", () => {
  beforeEach(() => vi.resetAllMocks());
  it("normalizes codes consistently", () => expect(normalizeCouponCode(" welcome20 ")).toBe("WELCOME20"));
  it("redeems an unlisted code created by the admin form", async () => {
    findCoupon.mockResolvedValue({ code: "WELCOME20", discount: 20, isPublic: false, expiresAt: new Date("2099-01-01") });
    await expect(validateCoupon("buyer", " welcome20 ")).resolves.toMatchObject({ code: "WELCOME20", discount: 20 });
  });
  it("rejects expired codes", async () => {
    findCoupon.mockResolvedValue({ discount: 20, expiresAt: new Date("2000-01-01") });
    await expect(validateCoupon("buyer", "OLD")).rejects.toThrow("INVALID_COUPON");
  });
  it("keeps member eligibility for unlisted codes", async () => {
    findCoupon.mockResolvedValue({ discount: 20, isPublic: false, forMember: true, expiresAt: new Date("2099-01-01") });
    findActiveMembership.mockResolvedValue(null);
    await expect(validateCoupon("buyer", "MEMBER")).rejects.toThrow("MEMBERS_ONLY");
  });
  it("includes the whole selected expiry date", async () => {
    await createCoupon({ code: "DAY", description: "Discount", discount: 10, expiresAt: "2099-01-01" });
    expect(insertCoupon).toHaveBeenCalledWith(expect.objectContaining({ expiresAt: new Date("2099-01-01T23:59:59.999Z") }));
  });
});
