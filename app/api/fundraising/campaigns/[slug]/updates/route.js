import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { extractClientIp } from "@/lib/mpesaSecurity";
import { createFundraisingCampaignUpdate, fundraisingAccess, fundraisingError, fundraisingJson, listPublicFundraisingCampaignUpdates } from "@/modules/fundraising";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  const limit = await checkRateLimit(`fundraising-updates:${extractClientIp(request)}`, 60, 60_000, { failClosed: true });
  if (!limit.allowed) return NextResponse.json({ error: "Campaign updates are temporarily unavailable" }, { status: limit.status || 429 });
  try {
    const { slug } = await params;
    const updates = await listPublicFundraisingCampaignUpdates(slug);
    if (!updates) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
    return NextResponse.json({ updates }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return fundraisingError(error); }
}

export async function POST(request, { params }) {
  const actor = await fundraisingAccess(request, null, "campaign-updates");
  if (actor.response) return actor.response;
  try {
    const { slug } = await params;
    return fundraisingJson(await createFundraisingCampaignUpdate(actor.userId, slug, await request.json()), 201);
  } catch (error) { return fundraisingError(error); }
}