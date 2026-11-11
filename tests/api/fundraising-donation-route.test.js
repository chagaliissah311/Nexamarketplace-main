import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), checkRateLimit: vi.fn(), startMpesaDonation: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock("@/modules/fundraising", () => ({ startMpesaDonation: mocks.startMpesaDonation }));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ error: vi.fn() }) } }));
vi.mock("@/lib/paymentProviderAvailability", () => ({ isPaymentProviderEnabled: (provider) => provider === "MPESA" }));

import { POST } from "@/app/api/fundraising/donations/route.js";

function makeRequest({ idempotencyKey = "donation-attempt-123456", body = {} } = {}) {
  return new Request("https://example.test/api/fundraising/donations", {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
    body: JSON.stringify(body),
  });
}

describe("fundraising donation API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.checkRateLimit.mockResolvedValue({ allowed: true });
    mocks.startMpesaDonation.mockResolvedValue({ donation: { id: "donation-1", status: "pending" }, checkoutRequestId: "ws_CO_1", reused: false });
  });

  it("requires Clerk authentication before creating a donation", async () => {
    mocks.auth.mockResolvedValue({ userId: null });

    const response = await POST(makeRequest());

    expect(response.status).toBe(401);
    expect(mocks.startMpesaDonation).not.toHaveBeenCalled();
  });

  it("rate limits and passes the authenticated user and idempotency header to the service", async () => {
    mocks.auth.mockResolvedValue({ userId: "user-1" });
    mocks.startMpesaDonation.mockResolvedValue({ donation: { id: "donation-1", status: "pending" }, checkoutRequestId: "ws_CO_1", reused: false });

    const response = await POST(makeRequest({ body: { campaignId: "campaign-1", amountCents: 15_000, phone: "0712345678" } }));

    expect(mocks.checkRateLimit).toHaveBeenCalledWith("fundraising-donation:user-1", 10, 60_000, { failClosed: true });
    expect(mocks.startMpesaDonation).toHaveBeenCalledWith(expect.objectContaining({
      donorId: "user-1",
      idempotencyKey: "donation-attempt-123456",
    }), "https://example.test");
    expect(response.status).toBe(202);
    await expect(response.json()).resolves.toMatchObject({ donationId: "donation-1", status: "pending", checkoutRequestId: "ws_CO_1" });
  });

  it("rejects a rate-limited request before calling the donation service", async () => {
    mocks.auth.mockResolvedValue({ userId: "user-1" });
    mocks.checkRateLimit.mockResolvedValue({ allowed: false });

    const response = await POST(makeRequest());

    expect(response.status).toBe(429);
    expect(mocks.startMpesaDonation).not.toHaveBeenCalled();
  });
});