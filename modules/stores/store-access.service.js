import {
  findActiveStoreAccess,
  findAdminLandlordStore,
  findAdminStoreAccess,
  findGrantableLandlordStore,
  findOwnedStoreForUser,
  findVendorByEmail,
  listAccessibleStoresForUser,
  revokeStoreAccess,
  upsertStoreAccess,
  updateStoreActivityById,
} from "./store-access.repository.js";

function readCookie(request, name) {
  const header = request?.headers?.get?.("cookie") || "";
  for (const part of header.split(";")) {
    const [key, ...valueParts] = part.trim().split("=");
    if (key !== name) continue;
    try {
      return decodeURIComponent(valueParts.join("="));
    } catch {
      return valueParts.join("=");
    }
  }
  return "";
}

export async function listAccessibleStores(userId, db) {
  if (!userId) return [];
  return listAccessibleStoresForUser(userId, db);
}

export async function findAccessibleStore(userId, storeId, db) {
  if (!userId || typeof storeId !== "string" || !storeId.trim()) return null;

  const owned = await findOwnedStoreForUser(userId, storeId, db);
  if (owned) return owned;
  const access = await findActiveStoreAccess(userId, storeId, db);
  return access?.store || null;
}

export async function getCurrentAccessibleStore(userId, request, db) {
  const url = new URL(request.url);
  const requestedStoreId = url.searchParams.get("storeId");
  if (requestedStoreId !== null) {
    return findAccessibleStore(userId, requestedStoreId, db);
  }

  const rememberedStoreId = readCookie(request, "vendor_active_store");
  if (rememberedStoreId) {
    return findAccessibleStore(userId, rememberedStoreId, db);
  }

  const stores = await listAccessibleStores(userId, db);
  return stores.find((store) => store.userId === userId) || stores[0] || null;
}

export async function getAdminStoreAccess(storeId, db) {
  const store = await findAdminLandlordStore(storeId, db);
  return store ? findAdminStoreAccess(storeId, db) : null;
}

export async function grantLandlordStoreAccess(storeId, email, adminId, db) {
  const store = await findGrantableLandlordStore(storeId, db);
  if (!store) throw new Error("STORE_NOT_SHAREABLE");
  const vendor = await findVendorByEmail(email, db);
  if (!vendor) throw new Error("VENDOR_NOT_FOUND");
  if (vendor.id === store.userId) throw new Error("STORE_OWNER_ALREADY_HAS_ACCESS");
  return upsertStoreAccess(vendor.id, storeId, adminId, db);
}

export function revokeLandlordStoreAccess(accessId, adminId, db) {
  return revokeStoreAccess(accessId, adminId, db);
}

export function setAccessibleStoreActivity(storeId, isActive) {
  return updateStoreActivityById(storeId, isActive);
}
