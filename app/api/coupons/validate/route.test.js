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
const request = () => new Request("https://example.test/api/coupons/validate", {
  method: "POST", body: JSON.stringify({ code: "123" }),
  headers: { "Content-Type": "application/json" },
});
describe("coupon validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.mockResolvedValue({ userId: "buyer" });
    prisma.coupon.findUnique.mockResolvedValue({
      code: "123", discount: 10, expiresAt: new Date("2099-01-01"),
      forMember: true, forNewUser: false,
    });
  });
  it("accepts a member coupon for an authenticated buyer", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ coupon: { code: "123", discount: 10 } });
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
});
