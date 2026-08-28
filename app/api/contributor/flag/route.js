import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { flagContribution } from "@/modules/contributions/index.js";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/contributor/flag" });

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`contrib-flag:${userId}:${ip}`, 10, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const body = await request.json();
    const { contributionId, reason } = body;

    if (!contributionId || !reason) {
      return NextResponse.json({ error: "contributionId and reason are required" }, { status: 400 });
    }

    const report = await flagContribution(contributionId, userId, reason);
    log.info({ userId, contributionId, reportId: report.id }, "Contribution flagged for moderation");

    return NextResponse.json({ report }, { status: 201 });
  } catch (error) {
    log.error({ err: error }, "Contribution flagging failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
