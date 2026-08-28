import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createContributionOrder } from "@/modules/contributions/index.js";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/contributor/orders" });

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`contrib-order:${userId}:${ip}`, 20, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const body = await request.json();
    const { contributionId, paymentMethod, amount } = body;

    if (!contributionId || !paymentMethod || !amount) {
      return NextResponse.json({ error: "contributionId, paymentMethod, and amount are required" }, { status: 400 });
    }

    const order = await createContributionOrder(contributionId, userId, paymentMethod, amount);
    log.info({ userId, contributionId, orderId: order.id }, "Contribution order created");

    return NextResponse.json({ order }, { status: 201 });
  } catch (error) {
    log.error({ err: error }, "Contribution order creation failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}
