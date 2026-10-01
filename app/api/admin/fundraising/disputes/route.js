import { z } from "zod";
import { fundraisingAccess, fundraisingJson, fundraisingError, financeRoles, listDisputes, openFundraisingDispute, reviewFundraisingDispute, executeFundraisingRefund } from "@/modules/fundraising";

export async function GET(request) {
  const actor = await fundraisingAccess(request, financeRoles, "disputes");
  if (actor.response) return actor.response;
  try { return fundraisingJson({ disputes: await listDisputes() }); } catch (error) { return fundraisingError(error); }
}

export async function PATCH(request) {
  const actor = await fundraisingAccess(request, financeRoles, "disputes");
  if (actor.response) return actor.response;
  try { return fundraisingJson(await reviewFundraisingDispute(actor.userId, await request.json())); } catch (error) { return fundraisingError(error); }
}

export async function POST(request) {
  const actor = await fundraisingAccess(request, financeRoles, "disputes");
  if (actor.response) return actor.response;
  try {
    const body = await request.json();
    if (body?.action === "open") {
      const { action, ...input } = z.object({ action: z.literal("open"), donationId: z.string().min(1), reason: z.string().trim().min(10).max(2000) }).strict().parse(body);
      return fundraisingJson(await openFundraisingDispute(actor.userId, input, true), 201);
    }
    const { transferId } = z.object({ transferId: z.string().uuid() }).strict().parse(body);
    return fundraisingJson(await executeFundraisingRefund(actor.userId, transferId));
  } catch (error) { return fundraisingError(error); }
}