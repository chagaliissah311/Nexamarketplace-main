import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import logger from '@/lib/logger'
import { buildAvailabilityCalendar } from '@/lib/availability'

const log = logger.child({ route: '/api/product/retrieve' })

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const productId = searchParams.get("id");
    const startDateParam = searchParams.get("startDate");
    const days = Math.min(Math.max(Number(searchParams.get("days") || 14), 7), 60);
    const startDate = startDateParam ? new Date(startDateParam) : new Date();

    if (!productId) {
      return NextResponse.json({ product: null }, { status: 200 });
    }

    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: {
        store: true,
        bookingSlots: {
          orderBy: { startDate: 'asc' },
        },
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

    const availability = buildAvailabilityCalendar({
      availabilityBlocks: (product.bookingSlots || []).filter((slot) => slot.note === 'availability:busy').map((slot) => ({ date: slot.startDate, isBusy: true, note: slot.note })),
      bookingSlots: product.bookingSlots || [],
      startDate,
      days,
    });

    return NextResponse.json({ product: { ...product, availability } }, { status: 200 });
  } catch (error) {
    log.error({ err: error }, 'Product fetch failed');
    return NextResponse.json({ product: null }, { status: 500 });
  }
}

