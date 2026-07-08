import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { sanitizeText } from "@/lib/sanitize";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";

const log = logger.child({ route: '/api/rating' })

export const dynamic = 'force-dynamic'

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const clientIp = request.headers.get("x-forwarded-for") || "unknown";
    const rateLimit = await checkRateLimit(`rating:${clientIp}`, 10, 60000);
    if (!rateLimit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const body = await request.json();
    const { productId, rating, review, orderId } = body;

    if (!productId || typeof rating !== 'number' || !Number.isInteger(rating)) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    if (rating < 1 || rating > 5) {
      return NextResponse.json({ error: "Rating must be between 1 and 5" }, { status: 400 });
    }

    const sanitizedReview = sanitizeText(typeof review === 'string' ? review : '');

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (orderId) {
      const existing = await prisma.rating.findUnique({
        where: {
          userId_productId_orderId: { userId, productId, orderId },
        },
      });

      if (existing) {
        return NextResponse.json({ error: "You already reviewed this order" }, { status: 409 });
      }
    }

    const purchasedOrderItem = await prisma.orderItem.findFirst({
      where: {
        productId,
        order: { userId },
      },
      include: { order: true },
    });

    if (!purchasedOrderItem) {
      return NextResponse.json({ error: "You can only review products you have purchased" }, { status: 403 });
    }

    const finalOrderId = orderId || purchasedOrderItem.orderId;

    const existingRating = await prisma.rating.findUnique({
      where: {
        userId_productId_orderId: { userId, productId, orderId: finalOrderId },
      },
    });

    if (existingRating) {
      return NextResponse.json({ error: "You already reviewed this product" }, { status: 409 });
    }

    const newRating = await prisma.rating.create({
      data: {
        rating,
        review: sanitizedReview,
        userId,
        productId,
        orderId: finalOrderId,
      },
      include: {
        user: { select: { id: true, name: true, image: true } },
        product: { select: { id: true, name: true, category: true } },
      },
    });

    return NextResponse.json({ rating: newRating }, { status: 201 });
  } catch (error) {
    log.error({ err: error }, 'Rating handler failed');
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
