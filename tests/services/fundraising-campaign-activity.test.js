import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findActiveCampaign: vi.fn(),
  getStats: vi.fn(),
  listRecent: vi.fn(),
  listLeaderboard: vi.fn(),
  getCached: vi.fn(),
}));

vi.mock("@/lib/cache", () => ({ getCached: mocks.getCached }));
vi.mock("@/modules/fundraising/donation.repository.js", () => ({
  findActiveFundraisingCampaignBySlug: mocks.findActiveCampaign,
  getFundraisingCampaignDonationStats: mocks.getStats,
  listRecentFundraisingDonations: mocks.listRecent,
  listFundraisingLeaderboard: mocks.listLeaderboard,
}));

import { getPublicCampaignActivity } from "../../modules/fundraising/campaign-activity.service.js";

describe("public fundraising live activity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findActiveCampaign.mockResolvedValue({ id: "campaign-1" });
    mocks.getStats.mockResolvedValue({ raisedAmountCents: "50000", donorCount: 2 });
    mocks.listRecent.mockResolvedValue([
      { id: "donation-private", amountCents: 20_000n, isAnonymous: true, showInLeaderboard: false, donorName: "Hidden", confirmedAt: new Date("2026-09-29T09:00:00.000Z"), donor: { name: "Private Person" } },
      { id: "donation-public", amountCents: 30_000n, isAnonymous: false, showInLeaderboard: true, donorName: null, confirmedAt: new Date("2026-09-29T10:00:00.000Z"), donor: { name: "Amina" } },
    ]);
    mocks.listLeaderboard.mockResolvedValue([{ donorId: "user-1", name: "Amina", amountCents: "30000", donationCount: 1 }]);
    mocks.getCached.mockImplementation(async (key, loader, options) => {
      expect(options).toMatchObject({ ttl: 8 });
      expect(options.tag).toMatch(/^fundraising:campaign-activity/);
      return loader();
    });
  });

  it("returns live totals and honors anonymous and leaderboard identity consent", async () => {
    const activity = await getPublicCampaignActivity("clinic");

    expect(mocks.getCached).toHaveBeenNthCalledWith(1, "fundraising:activity-campaign:clinic", expect.any(Function), expect.objectContaining({ tag: "fundraising:campaign-activity-slug:clinic" }));
    expect(mocks.getCached).toHaveBeenNthCalledWith(2, "fundraising:activity:campaign-1:feed", expect.any(Function), expect.objectContaining({ tag: "fundraising:campaign-activity:campaign-1" }));
    expect(activity).toMatchObject({
      raisedAmountCents: "50000",
      donorCount: 2,
      recentDonations: [
        { donorName: "Anonymous donor", message: null, amountCents: "20000" },
        { donorName: "Amina", message: null, amountCents: "30000" },
      ],
      leaderboard: [],
    });
    expect(mocks.listLeaderboard).not.toHaveBeenCalled();
  });

  it("loads leaderboard data only when requested", async () => {
    const activity = await getPublicCampaignActivity("clinic", { includeLeaderboard: true });

    expect(mocks.listLeaderboard).toHaveBeenCalledWith("campaign-1", 10);
    expect(activity.leaderboard).toEqual([{ name: "Amina", amountCents: "30000", donationCount: 1 }]);
  });
});