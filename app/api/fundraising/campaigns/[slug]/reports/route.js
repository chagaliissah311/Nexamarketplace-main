import { fundraisingAccess, fundraisingJson, fundraisingError, reportFundraisingCampaign } from "@/modules/fundraising";
export async function POST(request, { params }) {
  const actor = await fundraisingAccess(request, null, "reports");
  if (actor.response) return actor.response;
  try { return fundraisingJson(await reportFundraisingCampaign(actor.userId, (await params).slug, await request.json()), 201); }
  catch (error) { return fundraisingError(error); }
}
