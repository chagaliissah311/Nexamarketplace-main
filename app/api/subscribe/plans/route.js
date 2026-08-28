import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";
import { createSubscriptionPlan, listSubscriptionPlans } from "@/modules/subscriptions/index.js";

const log = logger.child({ route: "/api/subscribe/plans" });
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const plans = await listSubscriptionPlans();
    return NextResponse.json({ plans: plans || [] });
  } catch (error) {
    log.error({ err: error }, "Plans GET failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const rl = await checkRateLimit(`admin:plans:${admin.userId}`, 20, 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const created = await createSubscriptionPlan(await request.json());

    return NextResponse.json({ plan: created }, { status: 201 });
  } catch (error) {
    if (error.message === "PLAN_SLUG_EXISTS") return NextResponse.json({ error: "A plan with this slug already exists" }, { status: 409 });
    log.warn({ err: error }, "Plan POST failed");
    return NextResponse.json({ error: error.message || "Invalid plan" }, { status: 400 });
  }
}
