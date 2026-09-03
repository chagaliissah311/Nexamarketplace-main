// Rental management service. Consumers import through modules/rentals/index.js.
import prisma from "@/lib/prisma";

export async function findVendorStore(userId) {
  return prisma.store.findUnique({ where: { userId }, select: { id: true } });
}

export async function createRental(userId, { name, description, price, location, bedrooms, bathrooms, viewingFee, images, isAvailable = true }) {
  const store = await findVendorStore(userId);
  if (!store) throw new Error("Active store manager profile not found.");

  return prisma.product.create({
    data: {
      name,
      description,
      price,
      mrp: price,
      category: "KENYAN_RENTAL_HOUSES",
      subCategory: "Rental Listing",
      type: "IN_PERSON_SESSION",
      isAvailable: Boolean(isAvailable),
      images,
      storeId: store.id,
      location: location || "Eldoret",
      bedrooms,
      bathrooms,
      viewingFee: viewingFee ?? 200.0,
    },
  });
}

export async function updateRentalAvailability(rentalId, storeId, isAvailable) {
  const result = await prisma.product.updateMany({
    where: { id: rentalId, storeId },
    data: { isAvailable: Boolean(isAvailable) },
  });
  const ok = result.count > 0;
  if (ok) {
    try {
      const { invalidateCacheTag } = await import('@/lib/cache');
      await invalidateCacheTag('cache:products:keys');
      await invalidateCacheTag(`cache:store-products:${storeId}:keys`);
    } catch (e) {}
  }
  return ok;
}

export async function findRentalsForStore(storeId, { page = 1, limit = 25 } = {}) {
  const currentPage = Math.max(Number(page) || 1, 1);
  const resolvedLimit = Math.min(Math.max(Number(limit) || 25, 1), 100);
  const rows = await prisma.product.findMany({
    where: { storeId, category: "KENYAN_RENTAL_HOUSES" },
    orderBy: { createdAt: "desc" },
    skip: (currentPage - 1) * resolvedLimit,
    take: resolvedLimit + 1,
    select: {
      id: true,
      name: true,
      description: true,
      price: true,
      images: true,
      category: true,
      isAvailable: true,
      location: true,
      bedrooms: true,
      bathrooms: true,
      viewingFee: true,
      createdAt: true,
    },
  });
  const hasMore = rows.length > resolvedLimit;
  return {
    rentals: hasMore ? rows.slice(0, resolvedLimit) : rows,
    pagination: { page: currentPage, limit: resolvedLimit, hasMore },
  };
}
