import { revalidateTag } from "next/cache";
import { invalidateCacheTag } from "./cache";
export async function invalidateFundraisingCampaign(campaignId, slug) {
  revalidateTag("fundraising:campaigns", { expire: 0 });
  revalidateTag("fundraising:discover", { expire: 0 });
  if (campaignId) await invalidateCacheTag(`fundraising:campaign-activity:${campaignId}`);
  if (slug) await invalidateCacheTag(`fundraising:campaign-activity-slug:${slug}`);
}
