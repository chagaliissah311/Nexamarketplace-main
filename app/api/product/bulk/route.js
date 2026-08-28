import { getBulkProducts } from "@/modules/catalog";
import { NextResponse } from "next/server";
import logger from '@/lib/logger'

const log = logger.child({ route: '/api/product/bulk' })

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const body = await request.json();
    const productIds = body?.productIds;

    if (!Array.isArray(productIds) || productIds.length === 0) {
      return NextResponse.json({ products: {} }, { status: 200 });
    }

    const byId = await getBulkProducts(productIds);

    return NextResponse.json({ products: byId }, { status: 200 });
  } catch (error) {
    log.error({ err: error }, 'Bulk product fetch failed');
    return NextResponse.json({ products: {} }, { status: 500 });
  }
}
