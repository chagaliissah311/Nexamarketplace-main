// Homepage content service. Consumers import through modules/content/index.js.
import prisma from "@/lib/prisma";

export async function findUserStore(userId) {
  return prisma.store.findUnique({
    where: { userId },
    select: { id: true },
  }).catch(() => null);
}

export async function upsertFeaturedProducts(featuredProductsList, fallbackStoreId) {
  const results = [];
  for (const prod of featuredProductsList) {
    const productIdStr = String(prod.id || "");
    if (!productIdStr.startsWith("prod_")) continue;

    const assignedStoreId = prod.storeId || fallbackStoreId;
    if (!assignedStoreId) continue;

    try {
      const product = await prisma.product.upsert({
        where: { id: productIdStr },
        update: {
          name: prod.name || "Untitled Auto-Created Product",
          description: prod.description || "No description provided.",
          price: parseFloat(prod.price || "0"),
          mrp: parseFloat(prod.mrp || prod.price || "0"),
          images: Array.isArray(prod.images) ? prod.images : prod.image ? [prod.image] : [],
          category: prod.category || "MUSIC",
          isAvailable: prod.isAvailable !== false,
          storeId: String(assignedStoreId),
        },
        create: {
          id: productIdStr,
          name: prod.name || "Untitled Auto-Created Product",
          description: prod.description || "No description provided.",
          price: parseFloat(prod.price || "0"),
          mrp: parseFloat(prod.mrp || prod.price || "0"),
          images: Array.isArray(prod.images) ? prod.images : prod.image ? [prod.image] : [],
          category: prod.category || "MUSIC",
          subCategory: prod.subCategory || "Featured Listings",
          type: "DIGITAL_DOWNLOAD",
          isAvailable: prod.isAvailable !== false,
          storeId: String(assignedStoreId),
        },
      });
      results.push({ productId: productIdStr, storeId: assignedStoreId, success: true });
    } catch (dbSyncError) {
      results.push({ productId: productIdStr, storeId: assignedStoreId, success: false, error: dbSyncError.message });
    }
  }
  return results;
}

export async function deleteHomepageItem(type, targetId) {
  if (targetId.startsWith("prod_")) {
    const existingProduct = await prisma.product.findUnique({ where: { id: targetId } });
    if (existingProduct) {
      await prisma.product.delete({ where: { id: targetId } });
      try {
        const { invalidateCacheTag } = await import('@/lib/cache');
        await invalidateCacheTag('cache:products:keys');
        await invalidateCacheTag(`cache:store-products:${existingProduct.storeId}:keys`);
      } catch (e) {}
      return { deleted: true };
    }
  }
  return { deleted: false };
}
