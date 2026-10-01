import { fundraisingAccess, fundraisingJson, fundraisingError, financeRoles, listFinanceQueue, reviewCreatorPayout, executeCreatorPayout } from "@/modules/fundraising";
import { z } from "zod";
export async function GET(request) {
  const actor = await fundraisingAccess(request, financeRoles, "payouts");
  if (actor.response) return actor.response;
  try { return fundraisingJson({ requests: await listFinanceQueue() }); } catch (error) { return fundraisingError(error); }
}
export async function PATCH(request) {
  const actor = await fundraisingAccess(request, financeRoles, "payouts");
  if (actor.response) return actor.response;
  try { return fundraisingJson(await reviewCreatorPayout(actor.userId, await request.json())); } catch (error) { return fundraisingError(error); }
}
export async function POST(request) {
  const actor = await fundraisingAccess(request, financeRoles, "payouts");
  if (actor.response) return actor.response;
  try {
    const { transferId } = z.object({ transferId: z.string().uuid() }).strict().parse(await request.json());
    return fundraisingJson(await executeCreatorPayout(actor.userId, transferId));
  } catch (error) { return fundraisingError(error); }
}
