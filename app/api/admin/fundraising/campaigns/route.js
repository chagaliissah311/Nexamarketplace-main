import { NextResponse } from "next/server";
import { requireFundraisingAdminRole, getFundraisingModerationQueue, moderateFundraisingCampaign, fundraisingJson } from "@/modules/fundraising";
import { invalidateFundraisingCampaign } from "@/lib/fundraisingRevalidation";

export const dynamic = "force-dynamic";

const MODERATION_ROLES = ["super_admin", "moderator"];

export async function GET(request) {
  const admin = await requireFundraisingAdminRole(request, MODERATION_ROLES);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: admin.status || (admin.userId ? 403 : 401) });
  return fundraisingJson({ campaigns: await getFundraisingModerationQueue() });
}

export async function PATCH(request) {
  const admin = await requireFundraisingAdminRole(request, MODERATION_ROLES);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: admin.status || (admin.userId ? 403 : 401) });
  try {
    const campaign = await moderateFundraisingCampaign(admin.userId, await request.json());
    await invalidateFundraisingCampaign(campaign.id, campaign.slug);
    return fundraisingJson({ campaign });
  } catch (error) {
    if (error.name === "ZodError") return NextResponse.json({ error: "Invalid moderation decision", issues: error.issues }, { status: 400 });
    if (error.message === "CAMPAIGN_NOT_PENDING_REVIEW") return NextResponse.json({ error: "Campaign is no longer awaiting review" }, { status: 409 });
    return NextResponse.json({ error: "Campaign moderation failed" }, { status: 500 });
  }
}
