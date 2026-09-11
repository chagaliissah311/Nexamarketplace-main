import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, prisma } = vi.hoisted(() => ({
  auth: vi.fn(),
  // Match the generated client: the schema has no userSubscription model.
  prisma: { coupon: { findUnique: vi.fn() } },
}));
vi.mock("@clerk/nextjs/server", () => ({ auth }));
vi.mock("@/lib/prisma", () => ({ default: prisma }));
vi.mock("@/modules/entertainment/index.js", () => ({ createPurchaseEntitlements: vi.fn() }));

import { POST } from "./route.js";
import { placeOrder } from "@/modules/orders/index.js";

const request = () => new Request("https://example.test/api/coupons/validate", {
  method: "POST", body: JSON.stringify({ code: "123" }),
  headers: { "Content-Type": "application/json" },
});
describe("coupon validation without subscription support", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.mockResolvedValue({ userId: "buyer" });
    prisma.coupon.findUnique.mockResolvedValue({
      code: "123", discount: 10, expiresAt: new Date("2099-01-01"),
      forMember: true, forNewUser: false,
    });
  });
  it("reports membership unavailability without granting the discount", async () => {
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: expect.stringContaining("Member-only coupons are temporarily unavailable") });
  });
  it("accepts an all-buyer coupon without querying subscriptions", async () => {
    prisma.coupon.findUnique.mockResolvedValue({ code: "123", discount: 10, expiresAt: new Date("2099-01-01"), forMember: false });
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ coupon: { code: "123", discount: 10 } });
  });
  it("rejects nonexistent coupons as invalid", async () => {
    prisma.coupon.findUnique.mockResolvedValue(null);
    expect((await POST(request())).status).toBe(400);
  });
  it("requires authentication", async () => {
    auth.mockResolvedValue({ userId: null });
    expect((await POST(request())).status).toBe(401);
    expect(prisma.coupon.findUnique).not.toHaveBeenCalled();
  });
  it("also blocks direct checkout with a member coupon", async () => {
    await expect(placeOrder("buyer", {
      items: [{ productId: "product", quantity: 1 }], paymentMethod: "MPESA", couponCode: "123",
    })).rejects.toThrow("COUPON_MEMBERSHIP_UNAVAILABLE");
  });
});
