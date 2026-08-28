import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import logger from "@/lib/logger";
import { listUserSubscriptions, subscribeUser } from "@/modules/subscriptions/index.js";

const log = logger.child({ route: "/api/subscribe/user" });
export const dynamic = "force-dynamic";

export async function GET(request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const subscriptions = await listUserSubscriptions(userId);
    return NextResponse.json({ subscriptions: subscriptions || [] });
  } catch (error) {
    log.error({ err: error }, "User subscriptions GET failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { planId } = await request.json();
    if (!planId) {
      return NextResponse.json({ error: "planId is required" }, { status: 400 });
    }

    const created = await subscribeUser(userId, planId);

    return NextResponse.json({ subscription: created }, { status: 201 });
  } catch (error) {
    if (error.message === "PLAN_NOT_FOUND") return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    if (error.message === "ALREADY_SUBSCRIBED") return NextResponse.json({ error: "Already subscribed to this plan" }, { status: 409 });
    log.warn({ err: error }, "Subscribe POST failed");
    return NextResponse.json({ error: error.message || "Invalid subscription" }, { status: 400 });
  }
}
