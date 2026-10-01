import { fundraisingAccess, fundraisingJson, fundraisingError, listOwnerCampaigns, changeFundraisingCampaignStatus } from "@/modules/fundraising";
import { z } from "zod";
import { invalidateFundraisingCampaign } from "@/lib/fundraisingRevalidation";
export async function GET(request) {
  const actor = await fundraisingAccess(request, null, "creator");
  if (actor.response) return actor.response;
  try { return fundraisingJson({ campaigns: await listOwnerCampaigns(actor.userId) }); } catch (error) { return fundraisingError(error); }
}
export async function PATCH(request) {
  const actor = await fundraisingAccess(request, null, "creator");
  if (actor.response) return actor.response;
  try {
    const { slug, ...input } = z.object({ slug: z.string().min(1), status: z.literal("cancelled"), reason: z.string() }).strict().parse(await request.json());
    const result = await changeFundraisingCampaignStatus(actor.userId, slug, input);
    await invalidateFundraisingCampaign(result.id, slug);
    return fundraisingJson(result);
  } catch (error) { return fundraisingError(error); }
}
