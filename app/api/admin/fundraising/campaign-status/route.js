import { fundraisingAccess, fundraisingJson, fundraisingError, moderationRoles, changeFundraisingCampaignStatus } from "@/modules/fundraising";
import { z } from "zod";
import { invalidateFundraisingCampaign } from "@/lib/fundraisingRevalidation";
export async function PATCH(request) {
  const actor = await fundraisingAccess(request, moderationRoles, "campaign-status");
  if (actor.response) return actor.response;
  try {
    const { slug, ...input } = z.object({ slug: z.string().min(1), status: z.enum(["paused", "active", "cancelled"]), reason: z.string() }).strict().parse(await request.json());
    const result = await changeFundraisingCampaignStatus(actor.userId, slug, input, true);
    await invalidateFundraisingCampaign(result.id, slug);
    return fundraisingJson(result);
  } catch (error) { return fundraisingError(error); }
}
