import { sanitizeText } from "@/lib/sanitize";
import {
  aggregateReviews,
  aggregateMarketplaceReviews,
  aggregateMarketplaceLegacyRatings,
  findLegacyPurchasedItem,
  findLegacyRating,
  findPurchasedItem,
  findReview,
  findReviews,
  findUserReview,
  insertLegacyRating,
  insertReview,
  listPublicReviews,
  listPublicLegacyRatings,
  patchLegacyRating,
  patchReview,
  removeReview,
} from "./reviews.repository.js";

export async function getMarketplaceReviews(limit = 50) {
  const take = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const [reviews, legacyRatings, stats, legacyStats] = await Promise.all([
    listPublicReviews(take),
    listPublicLegacyRatings(take),
    aggregateMarketplaceReviews(),
    aggregateMarketplaceLegacyRatings(),
  ]);
  const normalizedLegacy = legacyRatings.map(({ review, ...rating }) => ({
    ...rating,
    id: `legacy-${rating.id}`,
    body: review,
    verified: true,
  }));
  const combined = [...reviews, ...normalizedLegacy]
    .sort((a, b) => Number(Boolean(b.verified)) - Number(Boolean(a.verified)) || new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, take);
  const count = (stats._count.rating || 0) + (legacyStats._count.rating || 0);
  const total = (stats._avg.rating || 0) * (stats._count.rating || 0) + (legacyStats._avg.rating || 0) * (legacyStats._count.rating || 0);
  return { reviews: combined, stats: { average: count ? total / count : 0, count } };
}

export async function getProductReviews(productId) {
  if (!productId) throw new Error("productId is required");
  const [reviews, stats] = await Promise.all([findReviews(productId), aggregateReviews(productId)]);
  return { reviews, stats: { average: stats._avg.rating || 0, count: stats._count.rating || 0 } };
}

export async function submitReview(userId, { productId, rating, body, orderId }) {
  const normalizedRating = Number(rating);
  const cleanBody = sanitizeText(typeof body === "string" ? body : "").trim();
  if (!productId || !cleanBody || !Number.isInteger(normalizedRating)) throw new Error("productId, integer rating, and body are required");
  if (normalizedRating < 1 || normalizedRating > 5) throw new Error("Rating must be an integer between 1 and 5");
  if (await findUserReview(userId, productId)) throw new Error("You have already reviewed this product");
  const verified = Boolean(orderId && await findPurchasedItem(userId, productId, orderId));
  return insertReview({ userId, productId, orderId: orderId || "", rating: normalizedRating, body: cleanBody, verified });
}

export async function editReview(userId, reviewId, { rating, body }) {
  const review = await findReview(reviewId);
  if (!review) throw new Error("Review not found");
  if (review.userId !== userId) throw new Error("You can only edit your own reviews");
  const data = {};
  if (rating != null) {
    const value = Number(rating);
    if (!Number.isInteger(value) || value < 1 || value > 5) throw new Error("Rating must be an integer between 1 and 5");
    data.rating = value;
  }
  if (body != null) data.body = sanitizeText(String(body)).trim();
  return patchReview(reviewId, data);
}

export async function deleteReview(userId, reviewId, isAdmin = false) {
  const review = await findReview(reviewId);
  if (!review) throw new Error("Review not found");
  if (review.userId !== userId && !isAdmin) throw new Error("You cannot delete this review");
  await removeReview(reviewId);
  return review;
}

export async function submitLegacyRating(userId, { productId, orderId, rating, review }) {
  if (!await findLegacyPurchasedItem(userId, productId, orderId)) throw new Error("PURCHASE_REQUIRED");
  const existing = await findLegacyRating(userId, productId, orderId);
  if (existing) {
    return { rating: await patchLegacyRating(existing.id, { rating, review, updatedAt: new Date() }), created: false };
  }
  return { rating: await insertLegacyRating({ rating, review, userId, productId, orderId }), created: true };
}
