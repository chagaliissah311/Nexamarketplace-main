import prisma from "@/lib/prisma";

export const landlordStoreFilter = {
  storeType: "RENTALS",
  status: "approved",
  isActive: true,
  landlordVerification: { is: { status: "approved" } },
};

export function listAccessibleStoresForUser(userId, db = prisma) {
  return db.store.findMany({
    where: {
      OR: [
        { userId },
        { ...landlordStoreFilter, accessGrants: { some: { userId, revokedAt: null, user: { is: { role: "VENDOR" } } } } },
      ],
    },
    select: {
      id: true,
      userId: true,
      name: true,
      storeType: true,
      status: true,
      isActive: true,
    },
    orderBy: [{ userId: "desc" }, { createdAt: "asc" }],
  });
}

export function findOwnedStoreForUser(userId, storeId, db = prisma) {
  return db.store.findFirst({
    where: { id: storeId, userId },
    select: { id: true, userId: true, name: true, storeType: true, status: true, isActive: true },
  });
}

export function findActiveStoreAccess(userId, storeId, db = prisma) {
  return db.storeAccess.findFirst({
    where: { userId, storeId, revokedAt: null, user: { is: { role: "VENDOR" } }, store: landlordStoreFilter },
    select: {
      store: {
        select: { id: true, userId: true, name: true, storeType: true, status: true, isActive: true },
      },
    },
  });
}

export function findAdminLandlordStore(storeId, db = prisma) {
  return db.store.findFirst({
    where: { id: storeId, storeType: "RENTALS" },
    select: { id: true },
  });
}

export function findGrantableLandlordStore(storeId, db = prisma) {
  return db.store.findFirst({
    where: { id: storeId, ...landlordStoreFilter },
    select: { id: true, userId: true },
  });
}

export function findVendorByEmail(email, db = prisma) {
  return db.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" }, role: "VENDOR" },
    select: { id: true, email: true, name: true },
  });
}

export function upsertStoreAccess(userId, storeId, adminId, db = prisma) {
  return db.storeAccess.upsert({
    where: { userId_storeId: { userId, storeId } },
    update: { grantedBy: adminId, revokedBy: null, revokedAt: null },
    create: { userId, storeId, grantedBy: adminId },
    select: { id: true, createdAt: true, user: { select: { id: true, name: true, email: true } } },
  });
}

export function findAdminStoreAccess(storeId, db = prisma) {
  return db.storeAccess.findMany({
    where: { storeId, revokedAt: null },
    select: { id: true, createdAt: true, user: { select: { id: true, name: true, email: true } } },
    orderBy: { createdAt: "asc" },
  });
}

export function revokeStoreAccess(accessId, adminId, db = prisma) {
  return db.storeAccess.updateMany({
    where: { id: accessId, revokedAt: null },
    data: { revokedAt: new Date(), revokedBy: adminId },
  });
}

export function updateStoreActivityById(storeId, isActive, db = prisma) {
  return db.store.updateMany({
    where: { id: storeId, status: "approved" },
    data: { isActive },
  });
}
