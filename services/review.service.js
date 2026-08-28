// Compatibility adapter. New code imports from @/modules/reviews.
import { deleteReview as removeReview, editReview, getProductReviews, submitReview } from "@/modules/reviews/index.js";

export const findReviewsForProduct = getProductReviews;
export const createReview = submitReview;
export function updateReview(reviewId, userId, data) { return editReview(userId, reviewId, data); }
export function deleteReview(reviewId, userId, isAdmin) { return removeReview(userId, reviewId, isAdmin); }
