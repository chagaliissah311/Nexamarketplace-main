import prisma from "@/lib/prisma";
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

    const uniqueIds = [...new Set(productIds.map((id) => String(id).trim()).filter(Boolean))];

    const products = await prisma.product.findMany({
      where: { id: { in: uniqueIds }, isAvailable: true },
      include: {
        store: true,
        rating: {
          select: {
            id: true,
            rating: true,
            review: true,
            user: { select: { name: true, image: true } },
            createdAt: true,
          },
        },
      },
    });

    const cleaned = products.map((product) => {
      if (product.store) {
        product.store = {
          ...product.store,
          userId: product.store.userId,
          user: undefined,
        };
      }
      return product;
    });

    const byId = Object.fromEntries(cleaned.map((product) => [product.id, product]));

    return NextResponse.json({ products: byId }, { status: 200 });
  } catch (error) {
    log.error({ err: error }, 'Bulk product fetch failed');
    return NextResponse.json({ products: {} }, { status: 500 });
  }
}
