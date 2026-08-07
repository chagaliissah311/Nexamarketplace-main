import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/user/access" });

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [grants, tickets, subscriptions] = await Promise.all([
      prisma.accessGrant.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        include: { product: { select: { id: true, name: true, type: true, images: true, downloadUrl: true, eventDate: true } } },
      }),
      prisma.ticket.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        include: { event: { select: { id: true, title: true, venue: true, startsAt: true, status: true, cancellationPolicy: true, refundPolicy: true } } },
      }),
      prisma.userSubscription.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        include: { plan: { select: { id: true, name: true, slug: true, price: true, interval: true, trialDays: true } } },
      }),
    ]);

    return NextResponse.json({ grants, tickets, subscriptions });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "User access fetch error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
