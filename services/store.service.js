import prisma from "@/lib/prisma";

export async function findPublicStores() {
  return prisma.store.findMany({
    where: { isActive: true, status: "approved" },
    select: {
      id: true,
      name: true,
      username: true,
      description: true,
      logo: true,
      town: true,
      city: true,
      subCounty: true,
      address: true,
      _count: { select: { products: true } },
    },
  });
}

export async function findPublicStoreById(id) {
  return prisma.store.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      description: true,
      logo: true,
      bannerImage: true,
      town: true,
      city: true,
      subCounty: true,
      address: true,
      email: true,
      isActive: true,
      status: true,
    },
  });
}

export async function findPublicStoreServices(storeId) {
  return prisma.product.findMany({
    where: { storeId, isAvailable: true },
    select: {
      id: true,
      name: true,
      price: true,
      mrp: true,
      images: true,
      type: true,
    },
  });
}

export async function findFeaturedStores() {
  return prisma.store.findMany({
    where: { isActive: true, status: "approved" },
    take: 4,
    select: { id: true, name: true, logo: true, description: true, address: true, username: true },
  });
}
