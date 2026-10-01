import { z } from "zod";
import { fundraisingAccess, fundraisingJson, fundraisingError, financeRoles, reconcileFundraisingTransfer } from "@/modules/fundraising";
export async function POST(request) {
  const actor = await fundraisingAccess(request, financeRoles, "transfer-reconcile");
  if (actor.response) return actor.response;
  try {
    const { transferId } = z.object({ transferId: z.string().uuid() }).strict().parse(await request.json());
    return fundraisingJson(await reconcileFundraisingTransfer(actor.userId, transferId));
  } catch (error) { return fundraisingError(error); }
}
