import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/subscribe/plans" });
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const plans = await prisma.subscriptionPlan.findMany({
      where: { isActive: true },
      include: { store: { select: { name: true } } },
      orderBy: { price: "asc" },
    });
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

    const body = await request.json();
    const { storeId, name, slug, description, price, interval = "month", trialDays } = body;

    if (!storeId || !name || !slug || !price) {
      return NextResponse.json({ error: "storeId, name, slug, and price are required" }, { status: 400 });
    }

    const existing = await prisma.subscriptionPlan.findUnique({ where: { slug }, select: { id: true } });
    if (existing) {
      return NextResponse.json({ error: "A plan with this slug already exists" }, { status: 409 });
    }

    const created = await prisma.subscriptionPlan.create({
      data: {
        storeId,
        name,
        slug,
        description: description || null,
        price: Number(price),
        interval: interval || "month",
        trialDays: trialDays ? Number(trialDays) : 0,
      },
    });

    return NextResponse.json({ plan: created }, { status: 201 });
  } catch (error) {
    log.error({ err: error }, "Plan POST failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 400 });
  }
}