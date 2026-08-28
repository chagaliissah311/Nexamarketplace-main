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
