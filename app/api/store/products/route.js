import { getCurrentAccessibleStore } from "@/modules/stores";
import { listOwnerStoreProducts, removeOwnedProduct, setOwnedProductAvailability } from "@/modules/catalog";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import redis from "@/lib/redisClient";
import { invalidateCacheTag, addCacheKey } from "@/lib/cache";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/store/products" });
const CACHE_TTL = 15;
const PAGE_SIZE = 20;

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const store = await getCurrentAccessibleStore(userId, request);
    if (!store) {
      if (new URL(request.url).searchParams.has("storeId")) {
        return NextResponse.json({ error: "Store not found or access denied" }, { status: 403 });
      }
      return NextResponse.json({ products: [], nextCursor: null, hasMore: false }, { status: 200 });
    }
    if (store.status !== "approved" || !store.isActive) {
      return NextResponse.json({ error: "Store not found or not approved" }, { status: 403 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`store-products:${userId}:${ip}`, 60, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } });
    }

    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const take = Math.min(parseInt(searchParams.get("limit") || String(PAGE_SIZE), 10), 100);

    const cacheKey = `cache:store-products:${store.id}:${cursor || "first"}:${take}`;

    try {
      const cached = await redis.get(cacheKey);
      if (cached) {
        const cachedJson = typeof cached === "string" ? JSON.parse(cached) : cached;
        log.info({ storeId: store.id, event: "cache_hit" });
        return NextResponse.json(cachedJson, {
          headers: { "X-Cache": "HIT", "Cache-Control": `private, max-age=${CACHE_TTL}` },
        });
      }
    } catch {}

    const response = await listOwnerStoreProducts(store.id, cursor, take);

    try {
      await redis.setex(cacheKey, CACHE_TTL, JSON.stringify(response));
      try { await addCacheKey(`cache:store-products:${store.id}:keys`, cacheKey); } catch {}
    } catch (redisError) {
      logger.warn({ error: redisError.message }, "Redis cache write failed for store products");
    }

    return NextResponse.json(response, {
      headers: {
        "X-Cache": "MISS",
        "Cache-Control": `private, max-age=${CACHE_TTL}, stale-while-revalidate=60`,
      },
    });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Store products fetch error");
    return NextResponse.json({ error: "Failed to load products" }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const store = await getCurrentAccessibleStore(userId, request);
    if (!store) {
      return NextResponse.json({ error: "Store not found or not approved" }, { status: 403 });
    }
    if (store.status !== "approved" || !store.isActive) return NextResponse.json({ error: "Store not found or not approved" }, { status: 403 });

    const body = await request.json();
    const { productId, isAvailable } = body || {};
    if (!productId || typeof isAvailable !== "boolean") {
      return NextResponse.json({ error: "Missing or invalid product update data" }, { status: 400 });
    }

    const updatedProduct = await setOwnedProductAvailability(store.id, productId, isAvailable);
    if (!updatedProduct) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    try {
      await invalidateCacheTag("cache:products:keys");
      await invalidateCacheTag(`cache:store-products:${store.id}:keys`);
    } catch (cacheError) {
      log.warn({ error: cacheError?.message }, "Failed to invalidate caches after store product update");
    }

    return NextResponse.json({ product: updatedProduct }, { status: 200 });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Store products PATCH error");
    return NextResponse.json({ error: "Failed to update product" }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const store = await getCurrentAccessibleStore(userId, request);
    if (!store) {
      return NextResponse.json({ error: "Store not found or not approved" }, { status: 403 });
    }
    if (store.status !== "approved" || !store.isActive) return NextResponse.json({ error: "Store not found or not approved" }, { status: 403 });

    const body = await request.json();
    const { productId } = body || {};
    if (!productId) {
      return NextResponse.json({ error: "Missing productId" }, { status: 400 });
    }

    const removed = await removeOwnedProduct(store.id, productId);
    if (!removed) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    try {
      await invalidateCacheTag("cache:products:keys");
      await invalidateCacheTag(`cache:store-products:${store.id}:keys`);
    } catch (cacheError) {
      log.warn({ error: cacheError?.message }, "Failed to invalidate caches after store product delete");
    }

    return NextResponse.json({ message: "Product deleted" }, { status: 200 });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Store products DELETE error");
    return NextResponse.json({ error: "Failed to delete product" }, { status: 500 });
  }
}
