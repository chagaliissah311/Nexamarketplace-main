import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import logger from '@/lib/logger'

const log = logger.child({ route: '/api/product/retrieve' })

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const productId = searchParams.get("id");

    if (!productId) {
      return NextResponse.json({ product: null }, { status: 200 });
    }

    const product = await prisma.product.findUnique({
      where: { id: productId },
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

    if (!product) {
      return NextResponse.json({ product: null }, { status: 404 });
    }

    if (product.store) {
      product.store = {
        ...product.store,
        userId: product.store.userId,
        user: undefined,
      };
    }

    return NextResponse.json({ product }, { status: 200 });
  } catch (error) {
    log.error({ err: error }, 'Product fetch failed');
    return NextResponse.json({ product: null }, { status: 500 });
  }
}

