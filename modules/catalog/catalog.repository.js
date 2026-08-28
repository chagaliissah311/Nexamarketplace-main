import prisma from "@/lib/prisma";

export const marketplaceWhere = Object.freeze({
  NOT: { category: "KENYAN_RENTAL_HOUSES" },
});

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

export function deleteCatalogProduct(id) {
  return prisma.$transaction(async (tx) => {
    const product = await tx.product.findUnique({ where: { id } });
    if (!product) return null;
    await tx.product.delete({ where: { id } });
    return product;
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
