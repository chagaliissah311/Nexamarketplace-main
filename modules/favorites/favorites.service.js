import { findFavorite, findFavorites, findProduct, insertFavorite, removeFavorite } from "./favorites.repository.js";

export async function listFavorites(userId, { cursor, take = 24 } = {}) {
  const size = Math.min(Math.max(Number(take) || 24, 1), 100);
  const rows = await findFavorites(userId, cursor, size);
  const hasMore = rows.length > size;
  if (hasMore) rows.pop();
  return { favorites: rows, nextCursor: hasMore ? rows.at(-1)?.id || null : null, hasMore, pageSize: size };
}

export async function toggleFavorite(userId, productId) {
  if (!productId) throw new Error("PRODUCT_ID_REQUIRED");
  if (!await findProduct(productId)) throw new Error("PRODUCT_NOT_FOUND");
  const existing = await findFavorite(userId, productId);
  if (existing) { await removeFavorite(existing.id); return { favorited: false }; }
  return { favorited: true, favorite: await insertFavorite(userId, productId) };
}
