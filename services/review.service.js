import prisma from "@/lib/prisma";

export async function findReviewsForProduct(productId) {
  const [reviews, stats] = await Promise.all([
    prisma.review.findMany({
      where: { productId },
      include: { user: { select: { id: true, name: true, image: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.review.aggregate({
      where: { productId },
      _avg: { rating: true },
      _count: { rating: true },
    }),
  ]);

  return {
    reviews,
    stats: {
      average: stats._avg.rating || 0,
      count: stats._count.rating || 0,
    },
  };
}

export async function createReview(userId, { productId, rating, body: reviewBody, orderId }) {
  if (!productId || !rating || !reviewBody) throw new Error("productId, rating, and body are required");
  if (rating < 1 || rating > 5 || !Number.isInteger(rating)) throw new Error("Rating must be an integer between 1 and 5");

  const existing = await prisma.review.findUnique({
    where: { userId_productId: { userId, productId } },
  });
  if (existing) throw new Error("You have already reviewed this product");

  let verified = false;
  if (orderId) {
    const orderItem = await prisma.orderItem.findFirst({
      where: { productId, orderId, order: { userId } },
    });
    if (orderItem) verified = true;
  }

  return prisma.review.create({
    data: {
      userId,
      productId,
      orderId: orderId || "",
      rating,
      body: reviewBody,
      verified,
    },
    include: { user: { select: { id: true, name: true, image: true } } },
  });
}

export async function updateReview(reviewId, userId, { rating, body: reviewBody }) {
  const review = await prisma.review.findUnique({ where: { id: reviewId } });
  if (!review) throw new Error("Review not found");
  if (review.userId !== userId) throw new Error("You can only edit your own reviews");

  return prisma.review.update({
    where: { id: reviewId },
    data: {
      ...(rating ? { rating: Math.min(5, Math.max(1, Number(rating))) } : {}),
      ...(reviewBody ? { body: reviewBody } : {}),
    },
    include: { user: { select: { id: true, name: true, image: true } } },
  });
}

export async function deleteReview(reviewId, userId, isAdmin) {
  const review = await prisma.review.findUnique({ where: { id: reviewId } });
  if (!review) throw new Error("Review not found");
  const isOwner = review.userId === userId;
  if (!isOwner && !isAdmin) throw new Error("You cannot delete this review");

  await prisma.review.delete({ where: { id: reviewId } });
  return { success: true };
}
