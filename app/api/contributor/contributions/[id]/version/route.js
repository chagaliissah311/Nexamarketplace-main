import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { uploadContributionVersion } from "@/modules/contributions/index.js";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/contributor/contributions/[id]/version" });

export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`contrib-version:${userId}:${ip}`, 10, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const changelog = formData.get("changelog") || "";

    if (!file || typeof file.arrayBuffer !== "function") {
      return NextResponse.json({ error: "Valid PDF file is required" }, { status: 400 });
    }

    if (file.size > 15 * 1024 * 1024) {
      return NextResponse.json({ error: "File too large (max 15MB)" }, { status: 413 });
    }

    const result = await uploadContributionVersion(userId, id, file, changelog);
    log.info({ userId, contributionId: id, version: result.version.version }, "Contribution version uploaded");
    return NextResponse.json({ contribution: result.contribution, version: result.version }, { status: 201 });
  } catch (error) {
    log.error({ err: error }, "Contribution version upload failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}
