import { fundraisingAccess, fundraisingJson, fundraisingError, openFundraisingDispute, closeFundraisingDispute, listDisputes } from "@/modules/fundraising";
export async function GET(request) {
  const actor = await fundraisingAccess(request, null, "disputes");
  if (actor.response) return actor.response;
  try { return fundraisingJson({ disputes: await listDisputes(actor.userId) }); } catch (error) { return fundraisingError(error); }
}
export async function POST(request) {
  const actor = await fundraisingAccess(request, null, "disputes");
  if (actor.response) return actor.response;
  try { return fundraisingJson(await openFundraisingDispute(actor.userId, await request.json()), 201); } catch (error) { return fundraisingError(error); }
}
export async function PATCH(request) {
  const actor = await fundraisingAccess(request, null, "disputes");
  if (actor.response) return actor.response;
  try { return fundraisingJson(await closeFundraisingDispute(actor.userId, await request.json())); } catch (error) { return fundraisingError(error); }
}
