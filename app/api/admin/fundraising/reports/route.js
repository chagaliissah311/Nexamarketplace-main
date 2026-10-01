import { fundraisingAccess, fundraisingJson, fundraisingError, moderationRoles, getFundraisingTrustQueue, reviewFundraisingReport } from "@/modules/fundraising";
export async function GET(request) {
  const actor = await fundraisingAccess(request, moderationRoles, "trust");
  if (actor.response) return actor.response;
  try { return fundraisingJson({ campaigns: await getFundraisingTrustQueue() }); } catch (error) { return fundraisingError(error); }
}
export async function PATCH(request) {
  const actor = await fundraisingAccess(request, moderationRoles, "trust");
  if (actor.response) return actor.response;
  try { return fundraisingJson(await reviewFundraisingReport(actor.userId, await request.json())); } catch (error) { return fundraisingError(error); }
}
