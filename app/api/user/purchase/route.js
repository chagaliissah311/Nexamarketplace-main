import { hasPurchasedProduct } from "@/modules/orders";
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

    return NextResponse.json({ hasPurchased: await hasPurchasedProduct(userId, productId) }, { status: 200 });
  } catch (error) {
    log.error({ err: error }, 'Purchase verify error');
    return NextResponse.json({ hasPurchased: false }, { status: 200 });
  }
}
