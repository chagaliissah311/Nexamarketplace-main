import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/subscribe/user" });
export const dynamic = "force-dynamic";

export async function GET(request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const subscriptions = await prisma.userSubscription.findMany({
      where: { userId, status: "ACTIVE" },
      include: { plan: { select: { name: true, price: true, interval: true, slug: true, storeId: true } } },
      orderBy: { createdAt: "desc" },
    });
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

    const plan = await prisma.subscriptionPlan.findUnique({ where: { id: planId, isActive: true }, select: { id: true, price: true, trialDays: true } });
    if (!plan) {
      return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    }

    const active = await prisma.userSubscription.findFirst({ where: { userId, planId, status: "ACTIVE" }, select: { id: true } });
    if (active) {
      return NextResponse.json({ error: "Already subscribed to this plan" }, { status: 409 });
    }

    const now = new Date();
    const endsAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const trialEndsAt = plan.trialDays > 0 ? new Date(now.getTime() + plan.trialDays * 24 * 60 * 60 * 1000) : null;

    const created = await prisma.userSubscription.create({
      data: {
        userId,
        planId: plan.id,
        status: "ACTIVE",
        startsAt: now,
        endsAt,
        trialEndsAt,
      },
    });

    return NextResponse.json({ subscription: created }, { status: 201 });
  } catch (error) {
    log.error({ err: error }, "Subscribe POST failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 400 });
  }
}