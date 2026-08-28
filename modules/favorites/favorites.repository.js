import prisma from "@/lib/prisma";

export const findFavorites = (userId, cursor, take) => prisma.favorite.findMany({ where: { userId }, take: take + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), orderBy: { id: "desc" }, include: { product: { include: { store: { select: { id: true, name: true, username: true } }, rating: true } } } });
export const findProduct = (id) => prisma.product.findUnique({ where: { id }, select: { id: true } });
export const findFavorite = (userId, productId) => prisma.favorite.findUnique({ where: { userId_productId: { userId, productId } } });
export const insertFavorite = (userId, productId) => prisma.favorite.create({ data: { userId, productId } });
export const removeFavorite = (id) => prisma.favorite.delete({ where: { id } });
