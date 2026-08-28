import prisma from "@/lib/prisma";

export function findApprovedStoreForOwner(userId) {
  return prisma.store.findFirst({ where: { userId, status: "approved", isActive: true } });
}

export function findStoreById(id, options = {}) {
  return prisma.store.findUnique({ where: { id }, ...options });
}

export function findApprovedStores(options = {}) {
  return prisma.store.findMany({ where: { isActive: true, status: "approved" }, ...options });
}
export function findPublicMarketplaceStores(location) {
  return prisma.store.findMany({
    where: {
      isActive: true, status: "approved", storeType: { not: "RENTALS" },
      ...(location ? { OR: ["address", "town", "city", "subCounty"].map((field) => ({ [field]: { contains: location, mode: "insensitive" } })) } : {}),
    },
    select: { id: true, name: true, username: true, description: true, bannerImage: true, logo: true, address: true, town: true, city: true, subCounty: true },
    take: 50,
  });
}

export function findAllStoresForAdmin() {
  return prisma.store.findMany({ include: {
    user: { select: { id: true, name: true, email: true } },
    landlordVerification: true,
  } });
}

export function moderateStore(id, status) {
  return prisma.$transaction(async (tx) => {
    const store = await tx.store.findUnique({ where: { id }, select: { storeType: true, userId: true } });
    if (!store) return null;
    if (status === "approved" && store.storeType === "RENTALS") {
      const verification = await tx.landlordVerification.findUnique({ where: { storeId: id }, select: { status: true } });
      if (verification?.status !== "approved") throw new Error("LANDLORD_VERIFICATION_REQUIRED");
    }
    const updated = await tx.store.update({ where: { id }, data: { status, isActive: status === "approved" } });
    if (status === "approved") {
      await tx.user.updateMany({ where: { id: store.userId, role: "BUYER" }, data: { role: "VENDOR" } });
    }
    return updated;
  });
}

export function deactivateStore(id) {
  return prisma.store.update({ where: { id }, data: { isActive: false, status: "deleted" } });
}

export function findStoreDashboard(userId) {
  return prisma.store.findUnique({ where: { userId }, include: {
    products: { select: { id: true, name: true, category: true, price: true, ticketsSold: true, images: true } },
    orders: { include: {
      orderItems: { select: { productId: true, quantity: true, price: true } },
      user: { select: { name: true, email: true, image: true } },
    } },
  } });
}

export function findRatingsForProducts(productIds) {
  return prisma.rating.findMany({
    where: { productId: { in: productIds } },
    include: { user: { select: { name: true, image: true } }, product: { select: { name: true } } },
  });
}
