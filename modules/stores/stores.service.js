import { findApprovedStoreForOwner, findApprovedStores, findStoreById } from "./stores.repository.js";

export { findApprovedStoreForOwner, findApprovedStores };

export async function getPublicStore(id, options = {}) {
  const store = await findStoreById(id, options);
  return store?.isActive && store?.status === "approved" ? store : null;
}
