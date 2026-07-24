import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import logger from '@/lib/logger'

const log = logger.child({ route: '/api/user/purchase' })

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ hasPurchased: false }, { status: 200 });
    }

    const { searchParams } = new URL(request.url);
    const productId = searchParams.get("productId");

    if (!productId) {
      return NextResponse.json({ error: "Missing productId" }, { status: 400 });
    }

    const purchasedItem = await prisma.orderItem.findFirst({
      where: {
        productId,
        order: {
          userId,
          status: { in: ["CONFIRMED", "COMPLETED"] },
        },
      },
      include: {
        order: { select: { userId: true } },
      },
    });

    return NextResponse.json({ hasPurchased: Boolean(purchasedItem) }, { status: 200 });
  } catch (error) {
    log.error({ err: error }, 'Purchase verify error');
    return NextResponse.json({ hasPurchased: false }, { status: 200 });
  }
}