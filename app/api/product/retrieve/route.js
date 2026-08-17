import { getProductWithDetails } from "@/lib/queries";
import cache from "@/lib/cache";
import { NextResponse } from "next/server";
import logger from '@/lib/logger'
import { buildAvailabilityCalendar } from '@/lib/availability'
import prisma from "@/lib/prisma";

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

    // Use optimized query with caching
    const product = await cache.getCachedProductDetails(productId, () => 
      getProductWithDetails(productId)
    );

    if (!product) {
      return NextResponse.json({ product: null }, { status: 404 });
    }

    // Fetch booking slots separately for availability calendar
    const bookingSlots = await prisma.bookingSlot.findMany({
      where: { productId },
      orderBy: { startDate: 'asc' },
    });

    // Build availability calendar from booking slots
    const availability = buildAvailabilityCalendar({
      availabilityBlocks: bookingSlots
        .filter((slot) => slot.note === 'availability:busy')
        .map((slot) => ({ date: slot.startDate, isBusy: true, note: slot.note })),
      bookingSlots,
      startDate,
      days,
    });

    // Set cache headers for HTTP caching too
    return NextResponse.json(
      { product: { ...product, availability } }, 
      { 
        status: 200,
        headers: {
          'Cache-Control': 'public, max-age=300, s-maxage=600',
          'Vary': 'Accept-Encoding'
        }
      }
    );
  } catch (error) {
    log.error({ err: error }, 'Product fetch failed');
    return NextResponse.json({ product: null }, { status: 500 });
  }
}

