import prisma from "@/lib/prisma";

const reviewer = { select: { id: true, name: true, image: true } };
export function findReviews(productId) { return prisma.review.findMany({ where: { productId }, include: { user: reviewer }, orderBy: { createdAt: "desc" } }); }
export function aggregateReviews(productId) { return prisma.review.aggregate({ where: { productId }, _avg: { rating: true }, _count: { rating: true } }); }
export function findReview(id) { return prisma.review.findUnique({ where: { id } }); }
export function findUserReview(userId, productId) { return prisma.review.findUnique({ where: { userId_productId: { userId, productId } } }); }
export function findPurchasedItem(userId, productId, orderId) { return prisma.orderItem.findFirst({ where: { productId, orderId, order: { userId, isPaid: true } } }); }
export function insertReview(data) { return prisma.review.create({ data, include: { user: reviewer } }); }
export function patchReview(id, data) { return prisma.review.update({ where: { id }, data, include: { user: reviewer } }); }
export function removeReview(id) { return prisma.review.delete({ where: { id } }); }
