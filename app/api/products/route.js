import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import redis, { hasRedis } from "@/lib/redisClient";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { acquireSlot, releaseSlot } from '@/lib/requestQueue';
import logger from "@/lib/logger";
import { addCacheKey } from "@/lib/cache";
import { shouldOpenCircuit } from "@/lib/circuitBreaker";
import { withDbRetry } from "@/lib/prisma";

const log = logger.child({ route: "/api/products" });
const CACHE_TTL = 300;
const PAGE_SIZE = 24;
const CACHE_PREFIX = "cache:products:";
const STALE_CACHE_TTL = 3600;

function isDbConnectionError(error) {
  const msg = String(error?.message || error || "").toLowerCase();
  return /timeout exceeded when trying to connect|connection timeout|connect.*timeout|timeout.*connect|econnrefused|econreset|connection terminated|connection refused|could not connect/i.test(msg);
}

const productSelection = {
  id: true,
  name: true,
  price: true,
  mrp: true,
  images: true,
  category: true,
  type: true,
  description: true,
  isAvailable: true,
  store: { select: { id: true, name: true, username: true } },
  rating: { select: { rating: true } },
  createdAt: true,
};

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    // 1. Extract query params immediately to make keys consistent
    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("search") || "").trim();
    const category = searchParams.get("category") || null;
    const username = searchParams.get("username") || null;
    const storeName = searchParams.get("storeName") || null;
    const location = searchParams.get("location") || null;
    const town = searchParams.get("town") || null;
    const city = searchParams.get("city") || null;
    const subCounty = searchParams.get("subCounty") || null;
    const type = searchParams.get("type") || null;
    const priceMin = searchParams.get("priceMin") || null;
    const priceMax = searchParams.get("priceMax") || null;
    const available = searchParams.get("available") === "true";
    const page = Number.parseInt(searchParams.get("page") || "1", 10);

    const safePage = Number.isFinite(page) && page > 0 ? page : 1;
    const safeSearch = search.length > 80 ? search.slice(0, 80) : search;
    const safeCategory = category && category.length > 80 ? category.slice(0, 80) : category;

    if (safeSearch.length > 80 || (safeCategory && safeCategory.length > 80)) {
      return NextResponse.json({ error: 'Invalid query parameters' }, { status: 400 });
    }

    // 2. Unify cache keys globally across the route
    const cacheKey = `${CACHE_PREFIX}${username || 'all'}:${storeName || 'all'}:${location || 'all'}:${safeCategory || 'all'}:${safeSearch}:${type || 'all'}:${priceMin || 'all'}:${priceMax || 'all'}:${available}:${safePage}`;
    const staleCacheKey = `${cacheKey}:stale`;

    // 3. Circuit Breaker check (Fail-fast with accurate cache lookup)
    const cb = shouldOpenCircuit();
    if (cb.open) {
      if (hasRedis) {
        try {
          const cached = await redis.get(cacheKey); // Fallback to live cache or stale cache
          if (cached) {
            const cachedJson = typeof cached === "string" ? JSON.parse(cached) : cached;
            log.warn({ reason: cb.reason, cacheKey }, 'Circuit open: serving cache');
            return NextResponse.json(cachedJson, { status: 200, headers: { 'X-Cache': 'HIT-STALE' } });
          }
        } catch (e) {
          log.warn({ err: e.message }, 'Circuit open and cache read failed');
        }
      }
      return NextResponse.json({ error: 'Service temporarily unavailable' }, { status: 503 });
    }

    // 4. Global API Rate Limiter
    const ip = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "global";
    const limit = await checkRateLimit(`products:${ip}`, 120, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json(
        { error: "Too many requests", retryAfter: limit.resetAt },
        { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
      );
    }

    // 5. Short-circuit category restriction before hitting cache layers or DB queues
    if (safeCategory === "KENYAN_RENTAL_HOUSES") {
      return NextResponse.json({ products: [], page: safePage, pageSize: PAGE_SIZE, total: 0, hasMore: false, totalPages: 0 }, { status: 200 });
    }

    // 6. Redis primary cache lookup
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

    // 7. DB Query Construction
    let where = { isAvailable: true, category: { not: "KENYAN_RENTAL_HOUSES" } };
    const storeFilter = {};

    if (username) storeFilter.username = username.toLowerCase();
    if (storeName) storeFilter.name = { contains: storeName, mode: "insensitive" };
    if (location) {
      storeFilter.OR = [
        { address: { contains: location, mode: "insensitive" } },
        { town: { contains: location, mode: "insensitive" } },
        { city: { contains: location, mode: "insensitive" } },
        { subCounty: { contains: location, mode: "insensitive" } },
      ];
    }

    // Specific location filters take precedence when provided
    if (town) storeFilter.town = { equals: town, mode: "insensitive" };
    if (city) storeFilter.city = { equals: city, mode: "insensitive" };
    if (subCounty) storeFilter.subCounty = { equals: subCounty, mode: "insensitive" };
    if (Object.keys(storeFilter).length) where.store = storeFilter;

    if (safeSearch) {
      where.OR = [
        { name: { contains: safeSearch, mode: "insensitive" } },
        { description: { contains: safeSearch, mode: "insensitive" } },
        { store: { name: { contains: safeSearch, mode: "insensitive" } } },
        { store: { username: { contains: safeSearch, mode: "insensitive" } } },
      ];
      const normalizedSearchCategory = safeSearch.replace(/\s+/g, "_").toUpperCase();
      const allowedCategories = [
        "DRAMA_AND_THEATER", "MUSIC", "DANCE", "KENYAN_RENTAL_HOUSES", "COMEDY",
        "ART_AND_CULTURE", "FASHION_AND_BEAUTY", "FILM_AND_MEDIA",
        "LIVE_ENTERTAINMENT", "COACHING_AND_MASTERCLASSES"
      ];
      if (allowedCategories.includes(normalizedSearchCategory)) {
        where.OR.push({ category: normalizedSearchCategory });
      }
    }
    if (type) where.type = type;
    
    if (priceMin || priceMax) {
      where.price = {};
      if (priceMin) where.price.gte = Number(priceMin);
      if (priceMax) where.price.lte = Number(priceMax);
    }

    if (safeCategory && safeCategory !== "ALL") {
      where.category = safeCategory;
    }

    const skip = (safePage - 1) * PAGE_SIZE;

    // 8. DB Concurrency Queue Confinement
    const rqKey = 'products';
    const dbPoolLimit = Math.max(1, Number(process.env.DATABASE_POOL_MAX) || 20);
    const requestedConcurrent = Number(process.env.REQUEST_QUEUE_MAX_CONCURRENT) || dbPoolLimit;
    const maxConcurrent = Math.min(requestedConcurrent, dbPoolLimit);
    const queueTimeoutMs = Number(process.env.REQUEST_QUEUE_TIMEOUT_MS) || 1000; // Lowered default timeout to prevent long delays

    const slot = await acquireSlot(rqKey, { maxConcurrent, timeoutMs: queueTimeoutMs });
    if (!slot.ok) {
      log.warn({ reason: slot.reason, queueKey: rqKey }, 'Request queue full/timeout; dropping back to stale cache');
      if (hasRedis) {
        try {
          const stale = await redis.get(staleCacheKey);
          if (stale) {
            const staleJson = typeof stale === 'string' ? JSON.parse(stale) : stale;
            return NextResponse.json(staleJson, {
              status: 200,
              headers: { 'X-Cache': 'HIT-STALE', 'Cache-Control': 'public, max-age=0, stale-while-revalidate=60' },
            });
          }
        } catch (cacheError) {
          log.warn({ err: cacheError.message }, 'Failed to read stale cache after queue timeout');
        }
      }
      
      const retryAfterSeconds = Math.max(1, Math.ceil(queueTimeoutMs / 1000));
      return NextResponse.json(
        { error: 'Server busy, try again', retryAfter: Date.now() + queueTimeoutMs },
        { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } }
      );
    }

    // 9. Execute DB Fetch
    try {
      const queryStart = Date.now();
      const productRows = await withDbRetry(() =>
        prisma.product.findMany({
          where,
          skip,
          take: PAGE_SIZE + 1,
          select: productSelection,
          orderBy: { createdAt: "desc" },
        })
      );

      const queryMs = Date.now() - queryStart;
      log.info({ page: safePage, queryMs }, "Products DB query completed");

      const hasMore = productRows.length > PAGE_SIZE;
      if (hasMore) productRows.pop();

      const response = { products: productRows, page: safePage, pageSize: PAGE_SIZE, hasMore };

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
        headers: {
          "X-Cache": "MISS",
          "Cache-Control": "public, max-age=300, stale-while-revalidate=60",
          "X-RateLimit-Limit": String(120),
          "X-RateLimit-Remaining": String(Math.max(0, 120 - (limit.current || 0))),
        },
      });
    } catch (dbError) {
      log.error({ error: dbError.message }, "Products DB fetch failed");
      if (hasRedis) {
        try {
          const stale = await redis.get(staleCacheKey);
          if (stale) {
            return NextResponse.json(typeof stale === 'string' ? JSON.parse(stale) : stale, {
              status: 200,
              headers: { 'X-Cache': 'HIT-STALE', 'Cache-Control': 'public, max-age=0, stale-while-revalidate=60' },
            });
          }
        } catch (cacheError) {
          log.warn({ err: cacheError.message }, 'Failed to read stale cache after DB error');
        }
      }
      const status = isDbConnectionError(dbError) ? 503 : 500;
      return NextResponse.json({ error: isDbConnectionError(dbError) ? 'Database unavailable' : 'Failed to load products' }, { status });
    } finally {
      try { await releaseSlot(rqKey); } catch (e) { log.warn({ err: e }, 'Failed to release request slot'); }
    }
  } catch (error) {
    log.error({ error: error.message }, "Products fetch error");
    const status = isDbConnectionError(error) ? 503 : 500;
    return NextResponse.json({ error: status === 503 ? "Database unavailable" : "Internal Server Error" }, { status });
  }
}
