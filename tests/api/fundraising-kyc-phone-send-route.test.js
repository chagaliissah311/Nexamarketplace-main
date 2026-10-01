import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), checkRateLimit: vi.fn(), sendCode: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock("@/modules/fundraising", () => ({ sendFundraisingKycPhoneCode: mocks.sendCode }));

import { POST } from "@/app/api/fundraising/kyc/phone/send/route.js";

function makeRequest() {
  return new Request("https://example.test/api/fundraising/kyc/phone/send", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ phone: "0712345678" }),
  });
}

describe("fundraising KYC phone send API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue({ userId: "user-1" });
    mocks.checkRateLimit.mockResolvedValue({ allowed: true });
    mocks.sendCode.mockResolvedValue({ phoneLastFour: "5678", debugCode: "123456" });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("uses the on-screen OTP rate-limit bucket", async () => {
    vi.stubEnv("SMS_PROVIDER", "onscreen");

    const response = await POST(makeRequest());

    expect(mocks.checkRateLimit).toHaveBeenCalledWith("fundraising-kyc-phone-onscreen:user-1", 3, 60 * 60_000, { failClosed: true });
    expect(response.status).toBe(200);
  });

  it("retains the existing rate-limit bucket for SMS providers", async () => {
    vi.stubEnv("SMS_PROVIDER", "africas-talking");

    const response = await POST(makeRequest());

    expect(mocks.checkRateLimit).toHaveBeenCalledWith("fundraising-kyc-phone:user-1", 3, 60 * 60_000, { failClosed: true });
    expect(response.status).toBe(200);
  });
});