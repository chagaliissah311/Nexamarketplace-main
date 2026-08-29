import prisma from "@/lib/prisma";

const reviewer = { select: { id: true, name: true, image: true } };
export function findReviews(productId) { return prisma.review.findMany({ where: { productId }, include: { user: reviewer }, orderBy: { createdAt: "desc" } }); }
export function listPublicReviews(take = 50) {
  return prisma.review.findMany({
    take,
    orderBy: [{ verified: "desc" }, { createdAt: "desc" }],
    include: {
      user: reviewer,
      product: { select: { id: true, name: true, images: true, store: { select: { id: true, name: true } } } },
    },
  });
}
export function aggregateMarketplaceReviews() {
  return prisma.review.aggregate({ _avg: { rating: true }, _count: { rating: true } });
}
export function listPublicLegacyRatings(take = 50) {
  return prisma.rating.findMany({
    where: { review: { not: "" } },
    take,
    orderBy: { createdAt: "desc" },
    include: {
      user: reviewer,
      product: { select: { id: true, name: true, images: true, store: { select: { id: true, name: true } } } },
    },
  });
}
export function aggregateMarketplaceLegacyRatings() {
  return prisma.rating.aggregate({ where: { review: { not: "" } }, _avg: { rating: true }, _count: { rating: true } });
}
export function aggregateReviews(productId) { return prisma.review.aggregate({ where: { productId }, _avg: { rating: true }, _count: { rating: true } }); }
export function findReview(id) { return prisma.review.findUnique({ where: { id } }); }
export function findUserReview(userId, productId) { return prisma.review.findUnique({ where: { userId_productId: { userId, productId } } }); }
export function findPurchasedItem(userId, productId, orderId) { return prisma.orderItem.findFirst({ where: { productId, orderId, order: { userId, isPaid: true } } }); }
export function insertReview(data) { return prisma.review.create({ data, include: { user: reviewer } }); }
export function patchReview(id, data) { return prisma.review.update({ where: { id }, data, include: { user: reviewer } }); }
export function removeReview(id) { return prisma.review.delete({ where: { id } }); }
export function findLegacyPurchasedItem(userId, productId, orderId) {
  return prisma.orderItem.findFirst({ where: { productId, order: { userId, id: orderId, isPaid: true } } });
}
export function findLegacyRating(userId, productId, orderId) {
  return prisma.rating.findFirst({ where: { userId, productId, orderId }, orderBy: { createdAt: "desc" } });
}
export function insertLegacyRating(data) { return prisma.rating.create({ data }); }
export function patchLegacyRating(id, data) { return prisma.rating.update({ where: { id }, data }); }
