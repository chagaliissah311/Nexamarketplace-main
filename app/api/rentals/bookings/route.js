import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from '@/lib/logger'

const log = logger.child({ route: '/api/rentals/bookings' })

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const productId = searchParams.get("productId");

    if (!productId) {
      return NextResponse.json({ error: "productId is required" }, { status: 400 });
    }

    const slots = await prisma.bookingSlot.findMany({
      where: {
        productId,
        status: { in: ["PENDING", "CONFIRMED"] },
        startDate: { gte: new Date() },
      },
      orderBy: { startDate: "asc" },
      include: {
        product: { select: { name: true, images: true } },
      },
    });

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

    const start = new Date(startDate);
    const end = new Date(endDate);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return NextResponse.json({ error: "Invalid date format" }, { status: 400 });
    }

    if (start >= end) {
      return NextResponse.json({ error: "endDate must be after startDate" }, { status: 400 });
    }

    const now = new Date();
    if (start < now) {
      return NextResponse.json({ error: "startDate cannot be in the past" }, { status: 400 });
    }
    const maxBookingDays = Math.max(1, Number(process.env.MAX_RENTAL_BOOKING_DAYS) || 365);
    if (end.getTime() - start.getTime() > maxBookingDays * 86_400_000) {
      return NextResponse.json({ error: `Bookings cannot exceed ${maxBookingDays} days` }, { status: 400 });
    }

    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: { store: true },
    });

    if (!product || !product.isAvailable || product.category !== "KENYAN_RENTAL_HOUSES") {
      return NextResponse.json({ error: "Product not found or not available for rental" }, { status: 404 });
    }

    const slot = await prisma.$transaction(
      async (tx) => {
        const conflict = await tx.bookingSlot.findFirst({
          where: {
            productId,
            OR: [
              {
                note: "availability:busy",
                startDate: { lt: end },
                endDate: { gt: start },
              },
              {
                status: { in: ["PENDING", "CONFIRMED"] },
                OR: [
                  { startDate: { lt: end }, endDate: { gt: start } },
                  { startDate: { gte: start, lt: end } },
                  { endDate: { gt: start, lte: end } },
                ],
              },
            ],
          },
        });

        if (conflict) {
          throw new Error("CONFLICT");
        }

        return tx.bookingSlot.create({
          data: {
            productId,
            buyerId: userId,
            startDate: start,
            endDate: end,
            note: note || null,
            status: "PENDING",
          },
          include: {
            product: { select: { name: true, images: true, location: true } },
          },
        });
      },
      { isolationLevel: "Serializable" }
    );

    return NextResponse.json({ slot }, { status: 201 });
  } catch (error) {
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
