import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  checkRateLimit: vi.fn(),
  extractClientIp: vi.fn(),
  isMpesaIpAllowed: vi.fn(),
  validateCallbackTimestamp: vi.fn(),
  verifyMpesaToken: vi.fn(),
  validateJsonRequest: vi.fn(),
  settleMpesaFundraisingDonation: vi.fn(),

  revalidateTag: vi.fn(),
  auth: vi.fn(),
  getStatus: vi.fn(),
  invalidateCacheTag: vi.fn(),
  fundraisingActivityTag: vi.fn(() => "activity-tag"),
}));

vi.mock("next/cache", () => ({ revalidateTag: mocks.revalidateTag }));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/modules/fundraising/donation-status.service.js", () => ({ getFundraisingDonationStatusForDonor: mocks.getStatus }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock("@/lib/mpesaSecurity", () => ({
  extractClientIp: mocks.extractClientIp,
  isMpesaIpAllowed: mocks.isMpesaIpAllowed,
  validateCallbackTimestamp: mocks.validateCallbackTimestamp,
  verifyMpesaToken: mocks.verifyMpesaToken,
}));
vi.mock("@/lib/requestValidation", () => ({ validateJsonRequest: mocks.validateJsonRequest }));
vi.mock("@/lib/cache", () => ({ invalidateCacheTag: mocks.invalidateCacheTag }));
vi.mock("@/modules/fundraising", () => ({
  settleMpesaFundraisingDonation: mocks.settleMpesaFundraisingDonation,

  getFundraisingDonationStatusForDonor: mocks.getStatus,
  FUNDRAISING_CAMPAIGNS_TAG: "fundraising-campaigns",
  fundraisingActivityTag: mocks.fundraisingActivityTag,
}));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ error: vi.fn(), info: vi.fn() }) } }));

import { POST as mpesaPost } from "@/app/api/fundraising/donations/mpesa-callback/route.js";

describe("fundraising payment callback routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("MPESA_CALLBACK_SECRET", "");
    mocks.checkRateLimit.mockResolvedValue({ allowed: true });
    mocks.extractClientIp.mockReturnValue("203.0.113.20");
    mocks.isMpesaIpAllowed.mockReturnValue(true);
    mocks.validateCallbackTimestamp.mockReturnValue({ valid: true });
    mocks.validateJsonRequest.mockReturnValue({ ok: true });
    mocks.settleMpesaFundraisingDonation.mockResolvedValue({ handled: true, settled: true });

  });
  afterEach(() => vi.unstubAllEnvs());

  it("extracts M-Pesa checkout ID, amount and receipt for server verification", async () => {
    const request = new Request("https://example.test/api/fundraising/donations/mpesa-callback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ Body: { stkCallback: {
        CheckoutRequestID: "mpesa-checkout-1",
        ResultCode: 0,
        CallbackMetadata: { Item: [
          { Name: "Amount", Value: 150 },
          { Name: "MpesaReceiptNumber", Value: "QHG123" },
        ] },
      } } }),
    });

    const response = await mpesaPost(request);

    expect(mocks.settleMpesaFundraisingDonation).toHaveBeenCalledWith(expect.objectContaining({
      checkoutRequestId: "mpesa-checkout-1",
      resultCode: "0",
      amountKes: 150,
      receipt: "QHG123",
      ipAddress: "203.0.113.20",
    }));
    expect(response.status).toBe(200);
  });

});
