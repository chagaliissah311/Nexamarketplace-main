import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { extractClientIp } from "@/lib/mpesaSecurity";
import { getPublicCampaignActivity } from "@/modules/fundraising";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  const rateLimit = await checkRateLimit(`fundraising-campaign-activity:${extractClientIp(request)}`, 60, 60_000, { failClosed: true });
  if (!rateLimit.allowed) return NextResponse.json({ error: "Activity is temporarily unavailable" }, { status: rateLimit.status || 429 });

  const { slug } = await params;
  const includeLeaderboard = new URL(request.url).searchParams.get("leaderboard") === "1";
  const activity = await getPublicCampaignActivity(slug, { includeLeaderboard });
  if (!activity) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });

  return NextResponse.json(activity, {
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });
}