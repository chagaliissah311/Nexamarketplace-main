import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from '@/lib/logger'
import { getUpcomingRentalBookings, requestRentalSlot } from "@/modules/bookings";

const log = logger.child({ route: '/api/rentals/bookings' })

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const productId = searchParams.get("productId");

    if (!productId) {
      return NextResponse.json({ error: "productId is required" }, { status: 400 });
    }

    const slots = await getUpcomingRentalBookings(productId);

    return NextResponse.json({ slots }, { status: 200 });
  } catch (error) {
    log.error({ err: error }, 'Booking slots fetch failed');
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`booking:${ip}`, 10, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const body = await request.json();
    const { productId, startDate, endDate, note } = body;

    if (!productId || !startDate || !endDate) {
      return NextResponse.json({ error: "productId, startDate, and endDate are required" }, { status: 400 });
    }

    const slot = await requestRentalSlot(userId, { productId, startDate, endDate, note });

    return NextResponse.json({ slot }, { status: 201 });
  } catch (error) {
    if (error.message === "Rental not found") return NextResponse.json({ error: "Rental not found" }, { status: 404 });
    if (error.message.includes("not available")) return NextResponse.json({ error: "Rental is not available" }, { status: 400 });
    if (error.message.includes("your own property")) return NextResponse.json({ error: "Cannot book your own property" }, { status: 403 });
    if (error.message === "INVALID_DATE") return NextResponse.json({ error: "Invalid date format" }, { status: 400 });
    if (error.message === "INVALID_RANGE") return NextResponse.json({ error: "endDate must be after startDate" }, { status: 400 });
    if (error.message === "PAST_START_DATE") return NextResponse.json({ error: "startDate cannot be in the past" }, { status: 400 });
    if (error.message === "BOOKING_TOO_LONG") return NextResponse.json({ error: "Booking duration exceeds the allowed maximum" }, { status: 400 });
    if (error.message === "RENTAL_UNAVAILABLE") return NextResponse.json({ error: "Product not found or not available for rental" }, { status: 404 });
    if (error.message === "CONFLICT" || error?.code === "P2034") {
      return NextResponse.json(
        { error: "Time slot is no longer available; refresh and try another slot" },
        { status: 409 }
      );
    }
    log.error({ err: error }, 'Booking creation failed');
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
