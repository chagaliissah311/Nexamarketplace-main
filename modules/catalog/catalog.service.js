import { archiveCatalogProduct, countCatalogProducts, createCatalogProduct, deleteOwnedProduct, findActiveBundleOffers, findBulkProducts, findCatalogProducts, findOwnerStoreProducts, findPublicStoreProducts, updateCatalogProduct, updateOwnedProduct } from "./catalog.repository.js";
import { validateListingKind } from "./domain/listing-kind.js";

export async function listCatalog({ where = {}, page = 1, pageSize = 24, select, include, count = true, orderBy }) {
  const normalizedPage = Math.min(Math.max(Number(page) || 1, 1), 1000);
  const normalizedSize = Math.min(Math.max(Number(pageSize) || 24, 1), 100);
  const skip = (normalizedPage - 1) * normalizedSize;
  const [rows, total] = await Promise.all([
    findCatalogProducts({ where, skip, take: normalizedSize + 1, select, include, orderBy }),
    count ? countCatalogProducts(where) : Promise.resolve(null),
  ]);
  const hasMore = rows.length > normalizedSize;
  if (hasMore) rows.pop();
  return { products: rows, page: normalizedPage, pageSize: normalizedSize, total, hasMore, totalPages: total == null ? null : Math.ceil(total / normalizedSize) };
}

export function publishListing(store, data) {
  validateListingKind(data, store);
  return createCatalogProduct({ ...data, storeId: store.id });
}

export function createAdminProduct(data) { return createCatalogProduct(data); }
export function setProductAvailability(id, isAvailable) { return updateCatalogProduct(id, { isAvailable }); }
export function removeCatalogProduct(id) { return archiveCatalogProduct(id); }
export async function listPublicStoreProducts(storeId, cursor, requestedTake = 20) {
  const take = Math.min(Math.max(Number(requestedTake) || 20, 1), 100);
  const rows = await findPublicStoreProducts(storeId, cursor, take);
  const hasMore = rows.length > take;
  if (hasMore) rows.pop();
  return { products: rows, nextCursor: hasMore ? rows.at(-1)?.id || null : null, hasMore };
}
export async function listOwnerStoreProducts(storeId, cursor, requestedTake = 20) {
  const take = Math.min(Math.max(Number(requestedTake) || 20, 1), 100);
  const rows = await findOwnerStoreProducts(storeId, cursor, take);
  const hasMore = rows.length > take;
  if (hasMore) rows.pop();
  const products = rows.map(({ bookingSlots, ...product }) => ({ ...product, bookedCount: bookingSlots?.length || 0 }));
  return { products, nextCursor: hasMore ? rows.at(-1)?.id || null : null, hasMore, pageSize: take };
}
export function setOwnedProductAvailability(storeId, id, isAvailable) { return updateOwnedProduct(storeId, id, { isAvailable }); }
export function removeOwnedProduct(storeId, id) { return deleteOwnedProduct(storeId, id); }
export async function getBulkProducts(ids) {
  const uniqueIds = [...new Set(ids.map((id) => String(id).trim()).filter(Boolean))];
  const products = await findBulkProducts(uniqueIds);
  return Object.fromEntries(products.map((product) => [product.id, product]));
}
export function listActiveBundleOffers() { return findActiveBundleOffers(); }
