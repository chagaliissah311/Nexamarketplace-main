import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cookies: vi.fn(),
  checkRateLimit: vi.fn(),
  findActiveContestantReferral: vi.fn(),
  setCookie: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: mocks.cookies }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock("@/modules/contestants", () => ({ findActiveContestantReferral: mocks.findActiveContestantReferral }));

import { POST } from "@/app/api/contestants/referral-capture/route.js";
import { verifyContestantReferral } from "@/lib/contestantAttribution";

const originalContestantSecret = process.env.CONTESTANT_ATTRIBUTION_SECRET;
const originalAmbassadorSecret = process.env.AMBASSADOR_ATTRIBUTION_SECRET;

describe("contestant referral capture route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CONTESTANT_ATTRIBUTION_SECRET = "test-contestant-secret";
    delete process.env.AMBASSADOR_ATTRIBUTION_SECRET;
    mocks.cookies.mockResolvedValue({ set: mocks.setCookie });
    mocks.checkRateLimit.mockResolvedValue({ allowed: true });
    mocks.findActiveContestantReferral.mockResolvedValue({
      id: "contestant-1",
      eventId: "event-1",
      referralCode: "TALENT-AMINA-ABCDEF01",
    });
  });

  afterEach(() => {
    if (originalContestantSecret === undefined) delete process.env.CONTESTANT_ATTRIBUTION_SECRET;
    else process.env.CONTESTANT_ATTRIBUTION_SECRET = originalContestantSecret;
    if (originalAmbassadorSecret === undefined) delete process.env.AMBASSADOR_ATTRIBUTION_SECRET;
    else process.env.AMBASSADOR_ATTRIBUTION_SECRET = originalAmbassadorSecret;
  });

  it("sets a signed, event-bound contestant cookie", async () => {
    const response = await POST(new Request("https://nexa.example/api/contestants/referral-capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventSlug: "talent-night", referralCode: "talent-amina-abcdef01" }),
    }));
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.valid).toBe(true);
    expect(verifyContestantReferral(payload.token)).toMatchObject({
      contestantId: "contestant-1", eventId: "event-1", code: "TALENT-AMINA-ABCDEF01",
    });
    expect(mocks.setCookie).toHaveBeenCalledWith("contestant_referral", payload.token, expect.objectContaining({
      httpOnly: true, sameSite: "lax", path: "/",
    }));
  });

  it("does not set attribution for an inactive or unknown code", async () => {
    mocks.findActiveContestantReferral.mockResolvedValue(null);
    const response = await POST(new Request("https://nexa.example/api/contestants/referral-capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventSlug: "talent-night", referralCode: "TALENT-UNKNOWN-12345678" }),
    }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ valid: false });
    expect(mocks.setCookie).not.toHaveBeenCalled();
  });
});
