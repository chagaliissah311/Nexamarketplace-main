// Authenticated product queries. Consumers import through modules/catalog/index.js.
import prisma from "@/lib/prisma";

export async function findProducts({ type, category, storeId, role, userId, cursor, take = 50 } = {}) {
  const resolvedTake = Math.min(Math.max(take, 1), 100);
  const where = {};
  if (role !== "ADMIN") where.event = { is: null };
  if (type) where.type = type;
  if (category && category !== "ALL") where.category = category;

  if (role === "VENDOR") {
    const vendorStore = await prisma.store.findFirst({ where: { userId } });
    if (!vendorStore) return { products: [], nextCursor: null, hasMore: false };
    where.storeId = vendorStore.id;
  } else if (storeId) {
    where.storeId = storeId;
  }

  const rows = await prisma.product.findMany({
    where,
    take: resolvedTake + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    orderBy: { createdAt: "desc" },
    include: { rating: true, store: true },
  });

  const hasMore = rows.length > resolvedTake;
  if (hasMore) rows.pop();
  return { products: rows, nextCursor: hasMore ? rows[resolvedTake - 1].id : null, hasMore, pageSize: resolvedTake };
}

export async function findVendorStore(userId) {
  return prisma.store.findFirst({ where: { userId } });
}
