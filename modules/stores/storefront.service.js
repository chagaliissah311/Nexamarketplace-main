// Public storefront queries. Consumers import through modules/stores/index.js.
import prisma, { withDbRetry } from "@/lib/prisma";
import { getCached } from "@/lib/cache";
import { publicProductWhere } from "@/lib/publicProductVisibility";

function isDatabaseUnavailable(error) {
  const message = error?.message || "";
  return (
    error?.code === "ECONNREFUSED" ||
    error?.code === "P1001" ||
    message.includes("ECONNREFUSED") ||
    message.includes("connect") ||
    message.includes("database") ||
    message.includes("timeout")
  );
}

function isPrismaQueryError(error) {
  return Boolean(error?.code) || Boolean(error?.meta) || Boolean(error?.message);
}

async function timeoutQuery(promise, timeoutMs) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error("Store query timed out")), timeoutMs)
    ),
  ]);
}

async function safelyQuery(fn, fallbackValue) {
  try {
    const timeoutMs = Number(process.env.DB_QUERY_TIMEOUT_MS || 5000);
    return await timeoutQuery(withDbRetry(fn), timeoutMs);
  } catch (error) {
    const allowBuildFallback = process.env.NEXT_PHASE === "phase-production-build";

    if (allowBuildFallback && (isDatabaseUnavailable(error) || isPrismaQueryError(error))) {
      console.warn("Falling back to empty store data because the database is unavailable:", error?.message || error);
      return fallbackValue;
    }

    throw error;
  }
}

export async function findPublicStores() {
  return safelyQuery(
    () =>
      prisma.store.findMany({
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
          user: { select: { verificationProfile: { select: { identityStatus: true, profileType: true, verifiedAt: true } } } },
          _count: { select: { products: { where: publicProductWhere } } },
        },
      }),
    []
  );
}

export async function findPublicStoreById(id) {
  return safelyQuery(
    async () => {
      const store = await prisma.store.findUnique({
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
          createdAt: true,
          userId: true,
          user: { select: { verificationProfile: { select: { identityStatus: true, profileType: true, verifiedAt: true } } } },
          _count: { select: { products: { where: publicProductWhere } } },
        },
      });
      if (!store || !store.isActive || store.status !== "approved") return null;

      const trustMetrics = await getCached(`seller-trust:${id}`, async () => {
        const [reviews, completedOrders, conversations, respondedConversations] = await Promise.all([
          prisma.review.aggregate({
            where: { verified: true, product: { storeId: id } },
            _avg: { rating: true },
            _count: { _all: true },
          }),
          prisma.order.count({ where: { storeId: id, status: { in: ["COMPLETED", "DELIVERED", "VIEWING_COMPLETED"] } } }),
          prisma.conversation.count({ where: { storeId: id } }),
          prisma.conversation.count({ where: { storeId: id, messages: { some: { senderId: store.userId } } } }),
        ]);
        return {
          averageRating: reviews._avg.rating || 0,
          reviewCount: reviews._count._all,
          completedOrders,
          responseRate: conversations ? Math.round((respondedConversations / conversations) * 100) : null,
        };
      }, { ttl: 300, tag: `store:${id}` });

      return {
        ...store,
        trustMetrics,
      };
    },
    null
  );
}

export async function findPublicStoreServices(storeId) {
  return safelyQuery(
    async () => {
      const products = await prisma.product.findMany({
        where: {
          storeId,
          isAvailable: true,
          ...publicProductWhere,
        },
        select: {
          id: true,
          name: true,
          price: true,
          mrp: true,
          images: true,
          type: true,
          videoPreviewUrl: true,
          videoPreviews: true,
        },
      });

      // ProductCard is a Client Component, so convert Prisma Decimal values
      // into plain serializable numbers before crossing the server boundary.
      return products.map((product) => ({
        ...product,
        price: Number(product.price),
        mrp: product.mrp == null ? null : Number(product.mrp),
      }));
    },
    []
  );
}

export async function findFeaturedStores() {
  return safelyQuery(
    () =>
      prisma.store.findMany({
        where: { isActive: true, status: "approved" },
        take: 4,
        select: {
          id: true,
          name: true,
          logo: true,
          description: true,
          address: true,
          username: true,
          user: { select: { verificationProfile: { select: { identityStatus: true, profileType: true } } } },
        },
      }),
    []
  );
}
