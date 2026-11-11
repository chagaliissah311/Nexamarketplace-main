import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), checkRateLimit: vi.fn(), startPesapalDonation: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock("@/modules/fundraising", () => ({ startPesapalDonation: mocks.startPesapalDonation }));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ error: vi.fn() }) } }));
vi.mock("@/lib/paymentProviderAvailability", () => ({ isPaymentProviderEnabled: (provider) => provider === "PESAPAL" }));

import { POST } from "@/app/api/fundraising/donations/pesapal/route.js";

describe("Pesapal fundraising donation route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.checkRateLimit.mockResolvedValue({ allowed: true });
    mocks.startPesapalDonation.mockResolvedValue({
      donation: { id: "donation-1", status: "pending" },
      trackingId: "track-1",
      redirectUrl: "https://pesapal.example/hosted",
      reused: false,
    });
  });

  it("requires an authenticated user before starting hosted checkout", async () => {
    mocks.auth.mockResolvedValue({ userId: null });
    const response = await POST(new Request("https://example.test/api/fundraising/donations/pesapal", { method: "POST", body: "{}" }));
    expect(response.status).toBe(401);
    expect(mocks.startPesapalDonation).not.toHaveBeenCalled();
  });

  it("binds the donor to Clerk and returns only the hosted redirect, never card input", async () => {
    mocks.auth.mockResolvedValue({ userId: "user-1" });
    const response = await POST(new Request("https://example.test/api/fundraising/donations/pesapal", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": "pesapal-donation-key-12345" },
      body: JSON.stringify({ campaignId: "campaign-1", amountCents: 15_000, phone: "0712345678" }),
    }));

    expect(mocks.startPesapalDonation).toHaveBeenCalledWith(expect.objectContaining({
      donorId: "user-1",
      campaignId: "campaign-1",
      amountCents: 15_000,
      idempotencyKey: "pesapal-donation-key-12345",
    }), "https://example.test");
    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({ redirectUrl: "https://pesapal.example/hosted", trackingId: "track-1" });
  });

  it("does not return a hosted payment URL for an already confirmed donation", async () => {
    mocks.auth.mockResolvedValue({ userId: "user-1" });
    mocks.startPesapalDonation.mockResolvedValue({
      donation: { id: "donation-1", status: "confirmed" },
      trackingId: "track-1",
      redirectUrl: "https://pesapal.example/hosted",
      reused: true,
    });

    const response = await POST(new Request("https://example.test/api/fundraising/donations/pesapal", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": "pesapal-donation-key-12345" },
      body: JSON.stringify({ campaignId: "campaign-1", amountCents: 15_000, donorEmail: "donor@example.test" }),
    }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ donationId: "donation-1", status: "confirmed", alreadyPaid: true });
  });
});