import prisma from "@/lib/prisma";

export function findApprovedStoreForOwner(userId) {
  return prisma.store.findFirst({ where: { userId, status: "approved", isActive: true } });
}

export function findStoreById(id, options = {}) {
  return prisma.store.findUnique({ where: { id }, ...options });
}
export function findLandlordVerification(storeId) { return prisma.landlordVerification.findUnique({ where: { storeId } }); }
export function updateLandlordVerification(storeId, data) { return prisma.landlordVerification.update({ where: { storeId }, data }); }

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
export function findOwnerStoreProfile(userId) {
  return prisma.store.findFirst({ where: { userId }, select: {
    id: true, name: true, username: true, description: true, logo: true, bannerImage: true, gallery: true,
    email: true, contact: true, address: true, town: true, city: true, subCounty: true, websiteUrl: true,
    storeType: true, status: true, isActive: true,
  } });
}
export function findVendorBalance(userId) { return prisma.vendorBalance.findUnique({ where: { userId }, select: { balance: true, heldAmount: true } }); }
export function updateOwnerStore(id, data) {
  return prisma.store.update({ where: { id }, data, select: {
    id: true, name: true, username: true, description: true, logo: true, bannerImage: true,
    gallery: true, email: true, contact: true, address: true, websiteUrl: true,
  } });
}
export function updateApprovedStoreActivity(userId, isActive) { return prisma.store.updateMany({ where: { userId, status: "approved" }, data: { isActive } }); }
export function findOwnerDashboardSummary(userId) {
  return prisma.$transaction(async (tx) => {
    const store = await tx.store.findFirst({ where: { userId, status: "approved" }, include: { _count: { select: { products: true, orders: true, conversationsAsVendor: true } } } });
    if (!store) return null;
    const [revenue, pendingOrders, activeProducts] = await Promise.all([
      tx.order.aggregate({ where: { storeId: store.id, status: "COMPLETED", isPaid: true }, _sum: { totalPrice: true } }),
      tx.order.count({ where: { storeId: store.id, status: { in: ["ORDER_PLACED", "BOOKING_REQUESTED", "CONFIRMED"] } } }),
      tx.product.count({ where: { storeId: store.id, isAvailable: true } }),
    ]);
    return { ...store, metrics: { totalRevenue: revenue._sum.totalPrice || 0, pendingOrders, activeProducts } };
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

export function findStoreForOwner(userId) { return prisma.store.findFirst({ where: { userId } }); }
export function findStoreByUsername(username) {
  return prisma.store.findFirst({ where: { username: { equals: username, mode: "insensitive" } }, select: { id: true } });
}
export function ensureVendorUser(userId, profile = {}) {
  return prisma.user.upsert({
    where: { id: userId },
    update: { role: "VENDOR" },
    create: { id: userId, email: profile.email || "", name: profile.name || "Clerk User", image: profile.image || "", role: "VENDOR" },
  });
}
export function createStoreApplication(userId, data) {
  return prisma.$transaction(async (tx) => {
    await tx.user.upsert({
      where: { id: userId }, update: { role: "VENDOR" },
      create: { id: userId, email: data.email || "", name: data.name, image: data.logo || "", role: "VENDOR" },
    });
    const store = await tx.store.create({
      data: {
        userId, name: data.name, description: data.description, username: data.username,
        email: data.email, contact: data.contact, address: data.address, town: data.town,
        city: data.city, subCounty: data.subCounty, logo: data.logo || "/placeholder.png", storeType: data.storeType,
        ...(data.landlordVerification ? { landlordVerification: { create: data.landlordVerification } } : {}),
      },
    });
    await tx.vendorBalance.upsert({ where: { userId }, create: { userId, balance: 0, heldAmount: 0 }, update: {} });
    return store;
  });
}
