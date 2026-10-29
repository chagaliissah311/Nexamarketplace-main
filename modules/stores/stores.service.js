import {
  deactivateStore,
  findAllStoresForAdmin,
  findApprovedStoreForOwner,
  findApprovedStores,
  findRatingsForProducts,
  findStoreById,
  findStoreDashboard,
  findStoreForOwner,
  findStoreByUsername,
  findLandlordVerification,
  findPublicMarketplaceStores,
  findOwnerDashboardSummary,
  findStoreDashboardSummary,
  findOwnerStoreProfile,
  findStoreProfileById,
  findVendorBalance,
  updateApprovedStoreActivity,
  updateOwnerStore,
  updateLandlordVerification,
  moderateStore,
  createStoreApplication,
} from "./stores.repository.js";
import { getSellerEarningsSummary, summarizeSellerEarnings } from "@/modules/earnings";

export { findApprovedStoreForOwner, findApprovedStores };

export async function getPublicStore(id, options = {}) {
  const store = await findStoreById(id, options);
  return store?.isActive && store?.status === "approved" ? store : null;
}

export async function getPublicStoreByUsername(username) {
  const store = await findStoreByUsername(username, {
    select: {
      id: true, name: true, username: true, description: true, logo: true,
      bannerImage: true, websiteUrl: true, address: true, town: true, city: true,
      subCounty: true, storeType: true,
      user: { select: { verificationProfile: { select: { identityStatus: true, profileType: true } } } },
    },
  });
  return store?.isActive && store?.status === "approved" ? store : null;
}

export function listStoresForAdmin() { return findAllStoresForAdmin(); }

export function listApprovedStoreSummaries() {
  return findApprovedStores({ select: {
    id: true, name: true, username: true, description: true, logo: true,
    bannerImage: true, address: true, email: true,
  } });
}
export function listPublicMarketplaceStores(location) { return findPublicMarketplaceStores(location); }
export async function getOwnerStoreProfile(userId) {
  const store = await findOwnerStoreProfile(userId);
  if (!store) return null;
  const [balance, ledgerEntries] = await Promise.all([
    findVendorBalance(userId),
    getSellerEarningsSummary(userId),
  ]);
  return {
    ...store,
    vendorBalance: { balance: Number(balance?.balance || 0), heldAmount: Number(balance?.heldAmount || 0) },
    earnings: summarizeSellerEarnings(ledgerEntries),
  };
}
export async function getStoreProfileForViewer(userId, storeId) {
  const store = await findStoreProfileById(storeId);
  if (!store) return null;
  const isOwner = store.userId === userId;
  const { userId: ownerId, ...profile } = store;
  if (!isOwner) return { ...profile, isOwner: false };
  const [balance, ledgerEntries] = await Promise.all([
    findVendorBalance(ownerId),
    getSellerEarningsSummary(ownerId),
  ]);
  return {
    ...profile,
    isOwner: true,
    vendorBalance: { balance: Number(balance?.balance || 0), heldAmount: Number(balance?.heldAmount || 0) },
    earnings: summarizeSellerEarnings(ledgerEntries),
  };
}
export function saveOwnerStoreProfile(id, data) { return updateOwnerStore(id, data); }
export function getOwnerDashboardSummary(userId) { return findOwnerDashboardSummary(userId); }
export function getStoreDashboardSummary(storeId) { return findStoreDashboardSummary(storeId); }
export function setApprovedStoreActivity(userId, isActive) { return updateApprovedStoreActivity(userId, isActive); }
export function getStoreForOwner(userId) { return findStoreForOwner(userId); }
export function getLandlordVerification(storeId) { return findLandlordVerification(storeId); }
export function reviewLandlordVerification(storeId, status, actorId, reason) {
  return updateLandlordVerification(storeId, {
    status,
    reviewedAt: status === "pending" ? null : new Date(),
    reviewedBy: status === "pending" ? null : actorId,
    rejectionReason: status === "rejected" ? String(reason || "Documents rejected") : null,
  });
}

export function updateStoreModeration(id, status) { return moderateStore(id, status); }
export function removeStore(id) { return deactivateStore(id); }

export async function submitStoreApplication(userId, data) {
  const existing = await findStoreForOwner(userId);
  if (existing) return { existing: true, store: existing };
  if (await findStoreByUsername(data.username)) throw new Error("USERNAME_TAKEN");
  return { existing: false, store: await createStoreApplication(userId, data) };
}

export async function getStoreRegistrationStatus(userId) {
  const store = await findStoreForOwner(userId);
  if (store) return store.status;
  return "not registered";
}

export async function getStoreDashboard(userId) {
  const store = await findStoreDashboard(userId);
  if (!store) return null;
  const { products, orders } = store;
  const ratings = products.length ? await findRatingsForProducts(products.map((product) => product.id)) : [];
  return buildStoreDashboard(products, orders, ratings);
}

export function buildStoreDashboard(products, orders, ratings, now = new Date()) {
  const categoryCount = {};
  products.forEach((product) => { categoryCount[product.category] = (categoryCount[product.category] || 0) + 1; });
  const sevenDaysAgo = new Date(now);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const averageRating = ratings.length ? ratings.reduce((sum, rating) => sum + rating.rating, 0) / ratings.length : 0;
  return {
    totalProducts: products.length,
    totalEarnings: orders.reduce((sum, order) => sum + (order.isPaid ? order.total : 0), 0),
    pendingEarnings: orders.reduce((sum, order) => sum + (!order.isPaid ? order.total : 0), 0),
    totalOrders: orders.length,
    confirmedOrders: orders.filter((order) => order.status === "CONFIRMED").length,
    cancelledOrders: orders.filter((order) => order.status === "CANCELLED").length,
    averageRating: Math.round(averageRating * 10) / 10,
    ratingsCount: ratings.length,
    recentOrders: orders.filter((order) => new Date(order.createdAt) >= sevenDaysAgo).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 20),
    topProducts: [...products].sort((a, b) => (b.ticketsSold || 0) - (a.ticketsSold || 0)).slice(0, 5),
    categoryBreakdown: Object.entries(categoryCount).map(([name, count]) => ({ name, count })),
  };
}
