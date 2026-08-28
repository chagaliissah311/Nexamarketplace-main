import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { sanitizeText } from "@/lib/sanitize";
import logger from "@/lib/logger";
import { invalidateProductDetails } from "@/lib/cache";

const log = logger.child({ route: "/api/reviews" });

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const productId = searchParams.get("productId");

    if (!productId) {
      return NextResponse.json({ error: "productId is required" }, { status: 400 });
    }

    const reviews = await prisma.review.findMany({
      where: { productId },
      include: {
        user: { select: { id: true, name: true, image: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    const stats = await prisma.review.aggregate({
      where: { productId },
      _avg: { rating: true },
      _count: { rating: true },
    });

    return NextResponse.json({
      reviews,
      stats: {
        average: stats._avg.rating || 0,
        count: stats._count.rating || 0,
      },
    });
  } catch (error) {
    log.error({ err: error }, "Reviews fetch failed");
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
    const limit = await checkRateLimit(`review:${ip}`, 5, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const body = await request.json();
    const { productId, rating, body: reviewBody, orderId } = body;

    if (!productId || !rating || !reviewBody) {
      return NextResponse.json({ error: "productId, rating, and body are required" }, { status: 400 });
    }

    if (rating < 1 || rating > 5 || !Number.isInteger(rating)) {
      return NextResponse.json({ error: "Rating must be an integer between 1 and 5" }, { status: 400 });
    }

    const existing = await prisma.review.findUnique({
      where: { userId_productId: { userId, productId } },
    });

    if (existing) {
      return NextResponse.json({ error: "You have already reviewed this product" }, { status: 409 });
    }

    let verified = false;
    if (orderId) {
      const orderItem = await prisma.orderItem.findFirst({
        where: {
          productId,
          orderId,
          order: { userId },
        },
      });
      if (orderItem) {
        verified = true;
      }
    }

    const review = await prisma.review.create({
      data: {
        userId,
        productId,
        orderId: orderId || "",
        rating,
        body: sanitizeText(typeof reviewBody === "string" ? reviewBody : ""),
        verified,
      },
      include: {
        user: { select: { id: true, name: true, image: true } },
      },
    });

    await invalidateProductDetails(productId);

    return NextResponse.json({ review }, { status: 201 });
  } catch (error) {
    log.error({ err: error, body }, "Review creation failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { reviewId, rating, body: reviewBody } = body;

    if (!reviewId) {
      return NextResponse.json({ error: "reviewId is required" }, { status: 400 });
    }

    const review = await prisma.review.findUnique({
      where: { id: reviewId },
    });

    if (!review) {
      return NextResponse.json({ error: "Review not found" }, { status: 404 });
    }

    if (review.userId !== userId) {
      return NextResponse.json({ error: "You can only edit your own reviews" }, { status: 403 });
    }

    const updated = await prisma.review.update({
      where: { id: reviewId },
      data: {
        ...(rating ? { rating: Math.min(5, Math.max(1, Number(rating))) } : {}),
        ...(reviewBody ? { body: sanitizeText(typeof reviewBody === "string" ? reviewBody : "") } : {}),
      },
      include: {
        user: { select: { id: true, name: true, image: true } },
      },
    });

    await invalidateProductDetails(updated.productId);

    return NextResponse.json({ review: updated }, { status: 200 });
  } catch (error) {
    log.error({ err: error, body }, "Review update failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const reviewId = searchParams.get("reviewId");

    if (!reviewId) {
      return NextResponse.json({ error: "reviewId is required" }, { status: 400 });
    }

    const review = await prisma.review.findUnique({
      where: { id: reviewId },
    });

    if (!review) {
      return NextResponse.json({ error: "Review not found" }, { status: 404 });
    }

    const isOwner = review.userId === userId;
    const isAdmin = process.env.ADMIN_EMAIL && (
      await (await import("@clerk/nextjs/server")).auth()
    ).sessionClaims?.email === process.env.ADMIN_EMAIL;

    if (!isOwner && !isAdmin) {
      return NextResponse.json({ error: "You cannot delete this review" }, { status: 403 });
    }

    await prisma.review.delete({
      where: { id: reviewId },
    });

    await invalidateProductDetails(review.productId);

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    log.error({ err: error, reviewId }, "Review deletion failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
