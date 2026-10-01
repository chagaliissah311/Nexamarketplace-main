import { getCached } from "@/lib/cache";
import {
  findActiveFundraisingCampaignBySlug,
  getFundraisingCampaignDonationStats,
  listFundraisingLeaderboard,
  listRecentFundraisingDonations,
} from "./donation.repository.js";
import { fundraisingActivityTag } from "./public-campaign.cache.js";

const ACTIVITY_CACHE_TTL_SECONDS = 8;

async function readCampaignActivity(campaignId, includeLeaderboard) {
  const [stats, recentDonations, leaderboard] = await Promise.all([
    getFundraisingCampaignDonationStats(campaignId),
    listRecentFundraisingDonations(campaignId, 8),
    includeLeaderboard ? listFundraisingLeaderboard(campaignId, 10) : Promise.resolve([]),
  ]);

  return {
    ...stats,
    recentDonations: recentDonations.map((donation) => ({
      id: donation.id,
      amountCents: donation.amountCents.toString(),
      donorName: donation.isAnonymous ? "Anonymous donor" : donation.showInLeaderboard ? donation.donorName || donation.donor?.name || "Supporter" : "Supporter",
      message: null,
      confirmedAt: donation.confirmedAt?.toISOString() || null,
    })),
    leaderboard: leaderboard.map(({ donorId, ...entry }) => entry),
  };
}

export async function getPublicCampaignActivity(slug, { includeLeaderboard = false } = {}) {
  const campaign = await getCached(`fundraising:activity-campaign:${slug}`, () => findActiveFundraisingCampaignBySlug(slug), {
    ttl: ACTIVITY_CACHE_TTL_SECONDS,
    tag: `fundraising:campaign-activity-slug:${slug}`,
  });
  if (!campaign) return null;

  const tag = fundraisingActivityTag(campaign.id);
  const key = `fundraising:activity:${campaign.id}:${includeLeaderboard ? "leaderboard" : "feed"}`;
  return getCached(key, () => readCampaignActivity(campaign.id, includeLeaderboard), {
    ttl: ACTIVITY_CACHE_TTL_SECONDS,
    tag,
  });
}