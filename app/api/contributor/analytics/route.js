import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { getContributorDownloads, getContributorLeaderboard } from "@/services/admin-contributor.service";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/contributor/analytics" });

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type") || "downloads";

    if (type === "leaderboard") {
      const leaderboard = await getContributorLeaderboard();
      return NextResponse.json({ leaderboard });
    }

    const downloads = await getContributorDownloads(userId);
    return NextResponse.json({ downloads });
  } catch (error) {
    log.error({ err: error }, "Analytics fetch failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
