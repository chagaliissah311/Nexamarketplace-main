import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { submitLegacyRating } from "@/modules/reviews";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";
import { sanitizeErrorMessage, sanitizeText } from "@/lib/sanitize";
import { invalidateProductDetails } from "@/lib/cache";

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

    if (!orderId) {
      return NextResponse.json({ error: "Order ID is required to submit a rating" }, { status: 400 });
    }

    try {
      const result = await submitLegacyRating(userId, { productId, orderId, rating, review: sanitizedReview });

      await invalidateProductDetails(productId);
      return NextResponse.json({ rating: result.rating }, { status: result.created ? 201 : 200 });
    } catch (dbError) {
      if (dbError.message === "PURCHASE_REQUIRED") {
        return NextResponse.json({ error: "You can only review products you have purchased" }, { status: 403 });
      }
      log.error({ err: dbError }, 'Rating database operation failed');
      return NextResponse.json(
        { error: 'Database operation failed. Please try again later.' },
        { status: 500 }
      );
    }
  } catch (error) {
    log.error({ err: error }, 'Rating handler failed');
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}
