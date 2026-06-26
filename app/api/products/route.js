import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import redis, { hasRedis } from "@/lib/redisClient";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { acquireSlot, releaseSlot } from '@/lib/requestQueue';
import logger from "@/lib/logger";
import { addCacheKey } from "@/lib/cache";
import { shouldOpenCircuit } from "@/lib/circuitBreaker";

const log = logger.child({ route: "/api/products" });
const CACHE_TTL = 300;
const PAGE_SIZE = 24;
const CACHE_PREFIX = "cache:products:";
const STALE_CACHE_TTL = 3600;

const productSelection = {
  id: true,
  name: true,
  price: true,
  mrp: true,
  images: true,
  imageAlt: true,
  category: true,
  type: true,
  description: true,
  isAvailable: true,
  store: { select: { id: true, name: true, username: true } },
  rating: { select: { rating: true } },
  createdAt: true,
};

export async function GET(request) {
  try {
    // circuit breaker: if DB is under stress, try to serve cache or fail fast
    const cb = shouldOpenCircuit();
    if (cb.open) {
      const { searchParams } = new URL(request.url);
      const search = searchParams.get("search") || "";
      const category = searchParams.get("category") || null;
      const username = searchParams.get("username") || null;
      const page = parseInt(searchParams.get("page") || "1", 10);
      const cacheKey = `${CACHE_PREFIX}${username}:${category}:${search}:${page}`;
      try {
        const cached = await redis.get(cacheKey);
        if (cached) {
          log.warn({ reason: cb.reason, cacheKey }, 'Circuit open: serving stale cache');
          return NextResponse.json(cached, { status: 200, headers: { 'X-Cache': 'HIT-STALE' } });
        }
      } catch (e) {
        log.warn({ err: e.message }, 'Circuit open and cache read failed');
      }

      return NextResponse.json({ error: 'Service temporarily unavailable' }, { status: 503 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global"
    const limit = await checkRateLimit(`products:${ip}`, 120, 60000)
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json(
        { error: "Too many requests", retryAfter: limit.resetAt },
        { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
      )
    }

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") || "";
    const category = searchParams.get("category") || null;
    const username = searchParams.get("username") || null;
    const storeName = searchParams.get("storeName") || null;
    const type = searchParams.get("type") || null;
    const priceMin = searchParams.get("priceMin") || null;
    const priceMax = searchParams.get("priceMax") || null;
    const available = searchParams.get("available") === "true";
    const page = parseInt(searchParams.get("page") || "1", 10);

    const cacheKey = `${CACHE_PREFIX}${username}:${storeName}:${category}:${search}:${type}:${priceMin}:${priceMax}:${available}:${page}`;
    const staleCacheKey = `${cacheKey}:stale`;

    if (!hasRedis) {
      log.warn({ cacheKey }, "Redis unavailable; skipping cache lookup");
    } else {
      try {
        const cached = await redis.get(cacheKey);
        if (cached) {
          const cachedJson = typeof cached === "string" ? JSON.parse(cached) : cached;
          log.info({ cacheKey, event: "hit" }, "Products served from cache");
          return NextResponse.json(cachedJson, {
            status: 200,
            headers: { "X-Cache": "HIT", "Cache-Control": "public, max-age=300, stale-while-revalidate=60" },
          });
        }
      } catch (redisError) {
        log.warn({ error: redisError.message }, "Redis cache read failed, falling back to DB");
      }
    }

    let where = { isAvailable: true, category: { not: "KENYAN_RENTAL_HOUSES" } };
    const storeFilter = {};

    if (username) {
      storeFilter.username = username.toLowerCase();
    }

    if (storeName) {
      storeFilter.name = { contains: storeName, mode: "insensitive" };
    }

    if (Object.keys(storeFilter).length) {
      where = { ...where, store: storeFilter };
    }

    if (search) {
      where = { ...where, name: { contains: search, mode: "insensitive" } };
    }

    if (type) {
      where = { ...where, type };
    }

    if (priceMin) {
      where = { ...where, price: { ...where.price, gte: Number(priceMin) } };
    }

    if (priceMax) {
      where = { ...where, price: { ...where.price, lte: Number(priceMax) } };
    }

    if (category && category !== "ALL" && category !== "KENYAN_RENTAL_HOUSES") {
      where = { ...where, category };
    } else if (category === "KENYAN_RENTAL_HOUSES") {
      return NextResponse.json({ products: [], page, pageSize: PAGE_SIZE, total: 0, hasMore: false, totalPages: 0 }, { status: 200 });
    }

    const skip = (page - 1) * PAGE_SIZE;

    // Try to acquire a processing slot to avoid DB overload. Configurable via env:
    // REQUEST_QUEUE_MAX_CONCURRENT (default 100) and REQUEST_QUEUE_TIMEOUT_MS (default 10000)
    const rqKey = 'products';
    const dbPoolLimit = Math.max(1, Number(process.env.DATABASE_POOL_MAX) || 20);
    const requestedConcurrent = Number(process.env.REQUEST_QUEUE_MAX_CONCURRENT) || dbPoolLimit;
    const maxConcurrent = Math.min(requestedConcurrent, dbPoolLimit);
    const queueTimeoutMs = Number(process.env.REQUEST_QUEUE_TIMEOUT_MS) || 10000;
    const slot = await acquireSlot(rqKey, { maxConcurrent, timeoutMs: queueTimeoutMs });
    if (!slot.ok) {
      log.warn({ reason: slot.reason, queueKey: rqKey, maxConcurrent, dbPoolLimit }, 'Request queued timeout or rejected');
      try {
        if (hasRedis) {
          const stale = await redis.get(staleCacheKey);
          if (stale) {
            const staleJson = typeof stale === 'string' ? JSON.parse(stale) : stale;
            log.warn({ reason: slot.reason, cacheKey }, 'Queue busy: serving stale cache');
            return NextResponse.json(staleJson, {
              status: 200,
              headers: { 'X-Cache': 'HIT-STALE', 'Cache-Control': 'public, max-age=0, stale-while-revalidate=60' },
            });
          }
        }
      } catch (cacheError) {
        log.warn({ err: cacheError.message }, 'Failed to read stale cache after queue timeout');
      }
      const retryAfterSeconds = Math.max(1, Math.ceil(queueTimeoutMs / 1000));
      return NextResponse.json(
        { error: 'Server busy, try again', retryAfter: Date.now() + queueTimeoutMs },
        { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } }
      );
    }

    // Fetch from DB while holding a processing slot, release slot in finally
    let productRows = [];
    try {
      const queryStart = Date.now();
      productRows = await prisma.product.findMany({
        where,
        skip,
        take: PAGE_SIZE + 1,
        select: productSelection,
        orderBy: { createdAt: "desc" },
      });
      const queryMs = Date.now() - queryStart;
      log.info({ page, queryMs, maxConcurrent, filledSlots: maxConcurrent }, "Products DB query completed");

      const hasMore = productRows.length > PAGE_SIZE;
      if (hasMore) productRows.pop();

      const response = {
        products: productRows,
        page,
        pageSize: PAGE_SIZE,
        hasMore,
      };

      if (hasRedis) {
        try {
          await redis.setex(cacheKey, CACHE_TTL, JSON.stringify(response));
          await redis.setex(staleCacheKey, STALE_CACHE_TTL, JSON.stringify(response));
          try { await addCacheKey("cache:products:keys", cacheKey); } catch {}
        } catch (redisError) {
          log.warn({ error: redisError.message }, "Redis cache write failed");
        }
      }

      return NextResponse.json(response, {
        status: 200,
        headers: { "X-Cache": "MISS", "Cache-Control": "public, max-age=300, stale-while-revalidate=60" },
      });
    } catch (dbError) {
      log.error({ error: { message: dbError.message, stack: dbError.stack } }, "Products DB fetch failed");
      try {
        if (hasRedis) {
          const stale = await redis.get(staleCacheKey);
          if (stale) {
            const staleJson = typeof stale === 'string' ? JSON.parse(stale) : stale;
            log.warn({ cacheKey }, 'DB error: serving stale cache');
            return NextResponse.json(staleJson, {
              status: 200,
              headers: { 'X-Cache': 'HIT-STALE', 'Cache-Control': 'public, max-age=0, stale-while-revalidate=60' },
            });
          }
        }
      } catch (cacheError) {
        log.warn({ err: cacheError.message }, 'Failed to read stale cache after DB error');
      }
      throw dbError;
    } finally {
      try { await releaseSlot(rqKey); } catch (e) { log.warn({ err: e }, 'Failed to release request slot'); }
    }
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Products fetch error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
