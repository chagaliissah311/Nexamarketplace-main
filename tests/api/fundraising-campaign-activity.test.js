import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  checkRateLimit: vi.fn(),
  extractClientIp: vi.fn(),
  getActivity: vi.fn(),
}));

vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock("@/lib/mpesaSecurity", () => ({ extractClientIp: mocks.extractClientIp }));
vi.mock("@/modules/fundraising", () => ({ getPublicCampaignActivity: mocks.getActivity }));

import { GET } from "@/app/api/fundraising/campaigns/[slug]/activity/route.js";

describe("public fundraising campaign activity route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.checkRateLimit.mockResolvedValue({ allowed: true });
    mocks.extractClientIp.mockReturnValue("203.0.113.5");
    mocks.getActivity.mockResolvedValue({ raisedAmountCents: "50000", donorCount: 2, recentDonations: [], leaderboard: [] });
  });

  it("serves public stats and requests leaderboard only when opted into the view", async () => {
    const response = await GET(new Request("https://example.test/api/fundraising/campaigns/clinic/activity?leaderboard=1"), { params: Promise.resolve({ slug: "clinic" }) });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ raisedAmountCents: "50000" });
    expect(mocks.getActivity).toHaveBeenCalledWith("clinic", { includeLeaderboard: true });
    expect(mocks.checkRateLimit).toHaveBeenCalledWith("fundraising-campaign-activity:203.0.113.5", 60, 60_000, { failClosed: true });
  });

  it("rejects excessive polling", async () => {
    mocks.checkRateLimit.mockResolvedValue({ allowed: false });

    const response = await GET(new Request("https://example.test/api/fundraising/campaigns/clinic/activity"), { params: Promise.resolve({ slug: "clinic" }) });

    expect(response.status).toBe(429);
    expect(mocks.getActivity).not.toHaveBeenCalled();
  });
});