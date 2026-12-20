import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { isPaymentProviderEnabled } from "@/lib/paymentProviderAvailability";
import logger from "@/lib/logger";
import {
  createVoteRecord,
  getActiveOptions,
  getUserVoteHistory,
  formatKes,
  getPollById,
  listPolls,
  getVoteCatalog,
  reconcilePendingPayHeroVotesForUser,
} from "@/modules/voting/index.js";

const log = logger.child({ route: "/api/votes" });

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const authRes = await auth();
    const userId = authRes.userId;
    if (!userId) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    const ip = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "global";
    const userAgent = request.headers.get("user-agent") || undefined;
    const rl = await checkRateLimit(`votes:${userId}`, 20, 60 * 1000);
    if (!rl.allowed) {
      log.warn({ userId, ip }, "Vote rate limited");
      return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429 });
    }
    const body = await request.json();
    const { optionId, voteCount, phoneNumber, paymentMethod = "PAYHERO", pollId } = body;
    if (!optionId || !voteCount || !phoneNumber) {
      return NextResponse.json({ success: false, error: "optionId, voteCount and phoneNumber are required" }, { status: 400 });
    }
    if (!isPaymentProviderEnabled(paymentMethod)) {
      return NextResponse.json({ success: false, error: "Unsupported voting payment method" }, { status: 400 });
    }
    const result = await createVoteRecord(userId, optionId, voteCount, phoneNumber, paymentMethod, pollId, ip, userAgent);
    return NextResponse.json({ success: true, ...result }, { status: 201 });
  } catch (error) {
    const msg = error?.message || "Sorry, that didn't work. Please try again.";
    log.error({ err: error }, "createVoteRecord failed");
    return NextResponse.json({ success: false, error: msg }, { status: 400 });
  }
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category") || undefined;
    const pollId = searchParams.get("pollId") || undefined;
    const history = searchParams.get("history");
    const poll = searchParams.get("poll");
    const catalog = searchParams.get("catalog");

    if (catalog === "true") {
      const data = await getVoteCatalog(pollId);
      return NextResponse.json({ success: true, data });
    }

    const authRes = await auth();
    const userId = authRes.userId;

    if (history === "me") {
      if (!userId) {
        return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
      }

      await reconcilePendingPayHeroVotesForUser(userId);
      const historyItems = await getUserVoteHistory(userId);
      return NextResponse.json({ success: true, data: historyItems, formatKes });
    }
    if (poll === "true" && pollId) {
      const data = await getPollById(pollId);
      return NextResponse.json({ success: true, data });
    }
    if (poll === "list") {
      const status = searchParams.get("status") || undefined;
      const page = Number(searchParams.get("page")) || 1;
      const limit = Math.min(50, Number(searchParams.get("limit")) || 20);
      const result = await listPolls({ category, status, page, limit });
      return NextResponse.json({ success: true, ...result });
    }
    const options = await getActiveOptions(category, pollId);
    return NextResponse.json({ success: true, data: options });
  } catch (error) {
    log.error({ err: error }, "GET /api/votes failed");
    return NextResponse.json({ success: false, error: "Failed to fetch vote data" }, { status: 500 });
  }
}
