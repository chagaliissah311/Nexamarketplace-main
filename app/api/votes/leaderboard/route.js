import { NextResponse } from "next/server";
import { getLeaderboard, getPollLeaderboard, getRevenueByCategory, getRevenueByPoll, formatKes } from "@/modules/voting/index.js";
import cache from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category") || undefined;
    const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit")) || 20));
    const pollId = searchParams.get("pollId") || undefined;
    const report = searchParams.get("report");

    if (report === "revenue") {
      if (pollId) {
        const data = await getRevenueByPoll(pollId);
        return NextResponse.json({ success: true, data });
      }
      const data = await getRevenueByCategory();
      return NextResponse.json({
        success: true,
        data,
        meta: { total: data.reduce((sum, r) => sum + r.totalRevenue, 0) },
      });
    }

    const cacheKey = pollId ? `votes:leaderboard:${pollId}:${limit}` : `votes:leaderboard:${category || "all"}:${limit}`;
    const data = await cache.getCached(cacheKey, async () => {
      const result = pollId ? await getPollLeaderboard(pollId, limit) : await getLeaderboard(category, limit);
      return result;
    }, { ttl: 30 });

    const categoriesList = [...new Set(data.map((o) => o.category))];
    return NextResponse.json({
      success: true,
      data,
      meta: { categories: categoriesList, total: data.length },
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: "Failed to fetch leaderboard" }, { status: 500 });
  }
}
