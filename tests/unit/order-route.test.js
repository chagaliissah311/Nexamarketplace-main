import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.hoisted(() => vi.fn());
const ensureUserMock = vi.hoisted(() => vi.fn());
const rateLimitMock = vi.hoisted(() => vi.fn());
const placeOrderMock = vi.hoisted(() => vi.fn());
const cookiesMock = vi.hoisted(() => vi.fn());

vi.mock("@clerk/nextjs/server", () => ({ auth: authMock }));
vi.mock("next/headers", () => ({ cookies: cookiesMock }));
vi.mock("@/lib/ensureAuthenticatedUser", () => ({ ensureAuthenticatedUser: ensureUserMock }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: rateLimitMock }));
vi.mock("@/modules/orders/index.js", () => ({ placeOrder: placeOrderMock }));
vi.mock("@/modules/administration", () => ({ createAuditLog: vi.fn().mockResolvedValue(true) }));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }) } }));

import { POST } from "@/app/api/order/route.js";

describe("order route buyer synchronization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.mockResolvedValue({ userId: "buyer-1" });
    ensureUserMock.mockResolvedValue({ id: "buyer-1" });
    rateLimitMock.mockResolvedValue({ allowed: true, resetAt: Date.now() + 60_000 });
    cookiesMock.mockResolvedValue({ get: vi.fn().mockReturnValue(undefined) });
    placeOrderMock.mockResolvedValue([{ id: "order-1", orderItems: [] }]);
  });

  it("ensures the Clerk buyer exists locally before creating an order", async () => {
    const request = new Request("http://localhost/api/order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: [{ productId: "product-1", quantity: 1 }],
        paymentMethod: "MPESA",
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(201);
    expect(ensureUserMock).toHaveBeenCalledWith("buyer-1");
    expect(ensureUserMock.mock.invocationCallOrder[0]).toBeLessThan(placeOrderMock.mock.invocationCallOrder[0]);
  });

  it("passes the signed cookie token before the localStorage fallback", async () => {
    cookiesMock.mockResolvedValue({
      get: vi.fn().mockReturnValue({ value: "signed-cookie-token" }),
    });
    const request = new Request("http://localhost/api/order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: [{ productId: "event-product", quantity: 1, ticketTierId: "tier-1" }],
        paymentMethod: "MPESA",
        referralTokenFallback: "signed-fallback-token",
        ambassadorPromoCode: "SARAH10",
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(201);
    expect(placeOrderMock).toHaveBeenCalledWith("buyer-1", expect.objectContaining({
      ambassadorPromoCode: "SARAH10",
      referralTokens: ["signed-cookie-token", "signed-fallback-token"],
    }));
  });

  it("returns the allowlisted own-store validation message instead of a generic 500", async () => {
    placeOrderMock.mockRejectedValue(new Error("You cannot order your own products."));
    const request = new Request("http://localhost/api/order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: [{ productId: "product-1", quantity: 1 }],
        paymentMethod: "MPESA",
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "You cannot order your own products." });
  });
});
