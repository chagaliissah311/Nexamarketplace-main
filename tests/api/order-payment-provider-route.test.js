import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  rateLimit: vi.fn(),
  prepareOrderPayment: vi.fn(),
  createNexaPayCheckout: vi.fn(),
  createPayHeroCheckout: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: mocks.rateLimit }));
vi.mock("@/modules/orders", () => ({ prepareOrderPayment: mocks.prepareOrderPayment }));
vi.mock("@/modules/payments", () => ({
  createNexaPayCheckout: mocks.createNexaPayCheckout,
  createPayHeroCheckout: mocks.createPayHeroCheckout,
}));

import { POST } from "@/app/api/orders/[orderId]/pay/route.js";

function request(paymentMethod) {
  return new Request("https://example.test/api/orders/order-1/pay", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ paymentMethod, phone: "0712345678" }),
  });
}

describe("order payment provider selection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue({ userId: "user-1" });
    mocks.rateLimit.mockResolvedValue({ allowed: true });
    mocks.prepareOrderPayment.mockImplementation(async (_userId, _orderId, { requestedMethod, phone }) => ({
      orderId: "order-1",
      paymentMethod: requestedMethod,
      paymentPhone: phone,
    }));
    mocks.createNexaPayCheckout.mockResolvedValue({ statusUrl: "https://example.test/orders?payment=processing" });
    mocks.createPayHeroCheckout.mockResolvedValue({ redirectUrl: "https://example.test/orders?payment=processing" });
  });

  afterEach(() => vi.restoreAllMocks());

  it("starts the explicitly selected PayHero payment", async () => {
    const response = await POST(request("PAYHERO"), { params: Promise.resolve({ orderId: "order-1" }) });

    expect(response.status).toBe(200);
    expect(mocks.createPayHeroCheckout).toHaveBeenCalledWith({
      userId: "user-1",
      orderIds: ["order-1"],
      paymentPhone: "0712345678",
      origin: "https://example.test",
    });
    expect(mocks.createNexaPayCheckout).not.toHaveBeenCalled();
  });

  it("starts the explicitly selected Nexus Pay payment", async () => {
    const response = await POST(request("NEXAPAY"), { params: Promise.resolve({ orderId: "order-1" }) });

    expect(response.status).toBe(200);
    expect(mocks.createNexaPayCheckout).toHaveBeenCalledWith({
      userId: "user-1",
      orderIds: ["order-1"],
      paymentPhone: "0712345678",
      origin: "https://example.test",
    });
    expect(mocks.createPayHeroCheckout).not.toHaveBeenCalled();
  });

  it("rejects unknown providers instead of silently routing to another provider", async () => {
    mocks.prepareOrderPayment.mockResolvedValue({
      orderId: "order-1",
      paymentMethod: "UNKNOWN",
      paymentPhone: "0712345678",
    });

    const response = await POST(request("UNKNOWN"), { params: Promise.resolve({ orderId: "order-1" }) });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "Unsupported payment method" });
    expect(mocks.createNexaPayCheckout).not.toHaveBeenCalled();
    expect(mocks.createPayHeroCheckout).not.toHaveBeenCalled();
  });
});
