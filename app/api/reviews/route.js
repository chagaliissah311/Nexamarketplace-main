import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";
import { invalidateProductDetails } from "@/lib/cache";
import { deleteReview, editReview, getProductReviews, submitReview } from "@/modules/reviews/index.js";

const log = logger.child({ route: "/api/reviews" });
const reviewClientErrors = new Set([
  "productId, integer rating, and body are required",
  "Rating must be an integer between 1 and 5",
  "You have already reviewed this product",
  "Review not found",
  "You can only edit your own reviews",
  "You cannot delete this review",
]);

function reviewErrorResponse(error) {
  const message = error?.message || "";
  if (!reviewClientErrors.has(message)) return { status: 500, message: "Internal Server Error" };
  if (message === "Review not found") return { status: 404, message };
  if (message.includes("own reviews") || message.includes("cannot delete")) return { status: 403, message };
  if (message.includes("already reviewed")) return { status: 409, message };
  return { status: 400, message };
}

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const productId = searchParams.get("productId");

    if (!productId) {
      return NextResponse.json({ error: "productId is required" }, { status: 400 });
    }

    return NextResponse.json(await getProductReviews(productId));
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
    const review = await submitReview(userId, { productId, rating, body: reviewBody, orderId });

    await invalidateProductDetails(productId);

    return NextResponse.json({ review }, { status: 201 });
  } catch (error) {
    const response = reviewErrorResponse(error);
    log[response.status === 500 ? "error" : "warn"]({ err: error }, "Review creation failed");
    return NextResponse.json({ error: response.message }, { status: response.status });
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

    const updated = await editReview(userId, reviewId, { rating, body: reviewBody });

    await invalidateProductDetails(updated.productId);

    return NextResponse.json({ review: updated }, { status: 200 });
  } catch (error) {
    const response = reviewErrorResponse(error);
    log[response.status === 500 ? "error" : "warn"]({ err: error }, "Review update failed");
    return NextResponse.json({ error: response.message }, { status: response.status });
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

    const isAdmin = process.env.ADMIN_EMAIL && (
      await (await import("@clerk/nextjs/server")).auth()
    ).sessionClaims?.email === process.env.ADMIN_EMAIL;
    const review = await deleteReview(userId, reviewId, isAdmin);

    await invalidateProductDetails(review.productId);

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    const response = reviewErrorResponse(error);
    log[response.status === 500 ? "error" : "warn"]({ err: error }, "Review deletion failed");
    return NextResponse.json({ error: response.message }, { status: response.status });
  }
}
