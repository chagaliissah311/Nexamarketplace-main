export const FUNDRAISING_CAMPAIGNS_TAG = "fundraising:campaigns";
export const FUNDRAISING_DISCOVER_TAG = "fundraising:discover";
export const fundraisingCampaignTag = (slug) => `fundraising:campaign:${slug}`;
export const fundraisingActivityTag = (campaignId) => `fundraising:campaign-activity:${campaignId}`;