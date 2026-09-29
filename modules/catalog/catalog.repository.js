import prisma from "@/lib/prisma";
import { publicProductWhere } from "@/lib/publicProductVisibility";

export const marketplaceWhere = publicProductWhere;

export function findCatalogProducts({ where = {}, skip = 0, take = 25, select, include, orderBy }) {
  return prisma.product.findMany({
    where: { AND: [marketplaceWhere, where] },
    skip,
    take,
    ...(select ? { select } : {}),
    ...(include ? { include } : {}),
    orderBy: orderBy || { createdAt: "desc" },
  });
}

export function countCatalogProducts(where = {}) {
  return prisma.product.count({ where: { AND: [marketplaceWhere, where] } });
}

export function createCatalogProduct(data) {
  return prisma.product.create({ data });
}

export function findCatalogProductById(id, options = {}) {
  return prisma.product.findFirst({
    where: { id, ...marketplaceWhere },
    ...options,
  });
}

export function updateCatalogProduct(id, data) { return prisma.product.update({ where: { id }, data }); }

export function archiveCatalogProduct(id) {
  return prisma.$transaction(async (tx) => {
    const product = await tx.product.findUnique({ where: { id } });
    if (!product) return null;
    return tx.product.update({ where: { id }, data: { archivedAt: new Date() } });
  });
}
export function findPublicStoreProducts(storeId, cursor, take) {
  return prisma.product.findMany({
    where: { storeId, isAvailable: true, ...marketplaceWhere },
    take: take + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, price: true, mrp: true, images: true, type: true, createdAt: true },
  });
}
export function findOwnerStoreProducts(storeId, cursor, take) {
  return prisma.product.findMany({
    where: { storeId, event: { is: null } }, take: take + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), orderBy: { createdAt: "desc" },
    select: {
      id: true, name: true, description: true, mrp: true, price: true, images: true,
      isAvailable: true, category: true,
      rating: { select: { rating: true, review: true, createdAt: true, user: { select: { name: true, image: true } } } },
      bookingSlots: {
      where: { note: { not: "availability:busy" }, status: { in: ["PENDING", "CONFIRMED"] }, endDate: { gt: new Date() } },
      select: { id: true },
      },
    },
  });
}
export function updateOwnedProduct(storeId, id, data) {
  return prisma.$transaction(async (tx) => {
    const owned = await tx.product.findFirst({ where: { id, storeId }, select: { id: true } });
    return owned ? tx.product.update({ where: { id }, data }) : null;
  });
}
export function deleteOwnedProduct(storeId, id) {
  return prisma.$transaction(async (tx) => {
    const owned = await tx.product.findFirst({ where: { id, storeId }, select: { id: true } });
    if (!owned) return null;
    await tx.product.delete({ where: { id } });
    return owned;
  });
}
export function findBulkProducts(ids) {
  return prisma.product.findMany({ where: { id: { in: ids }, ...marketplaceWhere }, include: {
    store: true,
    rating: { select: { id: true, rating: true, review: true, user: { select: { name: true, image: true } }, createdAt: true } },
  } });
}
export function findActiveBundleOffers() {
  return prisma.bundleOffer.findMany({ where: { isActive: true }, orderBy: { createdAt: "desc" } });
}
