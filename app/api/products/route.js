import { NextResponse } from "next/server";
import { listCatalog } from "@/modules/catalog/index.js";
import redis, { hasRedis } from "@/lib/redisClient";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { acquireSlot, releaseSlot } from '@/lib/requestQueue';
import logger from "@/lib/logger";
import { addCacheKey } from "@/lib/cache";
import { shouldOpenCircuit } from "@/lib/circuitBreaker";

const log = logger.child({ route: "/api/products" });
const CACHE_TTL = 300;
const PAGE_SIZE = 24;
// Version the cache whenever catalogue membership rules change so previously
// cached responses cannot leak excluded listings back into product grids.
const CACHE_PREFIX = "cache:products:v5:";
const STALE_CACHE_TTL = 3600;

function boundedParam(value, maxLength) {
  const normalized = String(value || '').trim();
  return normalized ? normalized.slice(0, maxLength) : null;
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
  store: {
    select: {
      id: true,
      name: true,
      username: true,
      logo: true,
      user: { select: { verificationProfile: { select: { identityStatus: true, profileType: true } } } },
    },
  },
  rating: { select: { rating: true } },
  createdAt: true,
};

export async function GET(request) {
  try {
    // 1. Extract query params immediately to make keys consistent
    const { searchParams } = new URL(request.url);
    const search = boundedParam(searchParams.get("search"), 80) || "";
    const searchTerms = search.split(/\s+/).filter((term) => term.length >= 2).slice(0, 6);
    const category = boundedParam(searchParams.get("category"), 64);
    const username = boundedParam(searchParams.get("username"), 64)?.toLowerCase() || null;
    const storeId = boundedParam(searchParams.get("storeId"), 64);
    const storeName = boundedParam(searchParams.get("storeName"), 80);
    const type = boundedParam(searchParams.get("type"), 64);
    const priceMinParam = searchParams.get("priceMin");
    const priceMaxParam = searchParams.get("priceMax");
    const rawPriceMin = priceMinParam == null ? NaN : Number(priceMinParam);
    const rawPriceMax = priceMaxParam == null ? NaN : Number(priceMaxParam);
    const priceMin = Number.isFinite(rawPriceMin) && rawPriceMin >= 0 ? rawPriceMin : null;
    const priceMax = Number.isFinite(rawPriceMax) && rawPriceMax >= 0 ? rawPriceMax : null;
    const available = searchParams.get("available") === "true";
    const parsedPage = Number.parseInt(searchParams.get("page") || "1", 10);
    const page = Number.isFinite(parsedPage) ? Math.min(Math.max(parsedPage, 1), 1000) : 1;
    const canCache = !search && !username && !storeId && !storeName && !category && !type && priceMin == null && priceMax == null && page <= 50;

    // 2. Unify cache keys globally across the route
    const cacheKey = `${CACHE_PREFIX}${username}:${storeId}:${storeName}:${category}:${search}:${type}:${priceMin}:${priceMax}:${available}:${page}`;
    const staleCacheKey = `${cacheKey}:stale`;

    // 3. Circuit Breaker check (Fail-fast with accurate cache lookup)
    const cb = shouldOpenCircuit();
    if (cb.open) {
      if (hasRedis && canCache) {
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
    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`products:${ip}`, 300, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json(
        { error: "Too many requests", retryAfter: limit.resetAt },
        { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
      );
    }

    // 5. Redis primary cache lookup
    if (hasRedis && canCache) {
      try {
        const cached = await redis.get(cacheKey);
        if (cached) {
          const cachedJson = typeof cached === "string" ? JSON.parse(cached) : cached;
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
    // Housing rentals have their own /rentals catalogue and API. Keep this
    // endpoint limited to marketplace products and creative services.
    let where = { ...(available ? { isAvailable: true } : {}) };
    const storeFilter = {};

    if (username) storeFilter.username = username.toLowerCase();
    if (storeId) storeFilter.id = storeId;
    if (storeName) storeFilter.name = { contains: storeName, mode: "insensitive" };
    if (Object.keys(storeFilter).length) where.store = storeFilter;
    if (searchTerms.length) {
      where.OR = searchTerms.flatMap((term) => [
        { name: { contains: term, mode: "insensitive" } },
        { description: { contains: term, mode: "insensitive" } },
        { subCategory: { contains: term, mode: "insensitive" } },
        { location: { contains: term, mode: "insensitive" } },
        { store: { name: { contains: term, mode: "insensitive" } } },
      ]);
    }
    if (type) where.type = type;
    
    if (priceMin || priceMax) {
      where.price = {};
      if (priceMin != null) where.price.gte = priceMin;
      if (priceMax != null) where.price.lte = priceMax;
    }

    if (category && category !== "ALL") {
      where.category = category;
    }

    // 8. DB Concurrency Queue Confinement
    const rqKey = 'products';
    const dbPoolLimit = Math.max(1, Number(process.env.DATABASE_POOL_MAX) || (process.env.VERCEL ? 5 : 10));
    const requestedConcurrent = Number(process.env.REQUEST_QUEUE_MAX_CONCURRENT) || dbPoolLimit;
    const maxConcurrent = Math.min(requestedConcurrent, dbPoolLimit);
    const queueTimeoutMs = Number(process.env.REQUEST_QUEUE_TIMEOUT_MS) || 2000; // Lowered default timeout to prevent long delays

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
      const catalogue = await listCatalog({
        where, page, pageSize: PAGE_SIZE, select: productSelection,
        count: !(search || storeName),
        orderBy: [{ isAvailable: "desc" }, { createdAt: "desc" }],
      });
      const productRows = catalogue.products;
      const total = catalogue.total;
      
      const queryMs = Date.now() - queryStart;
      if (queryMs > 500) log.warn({ page, queryMs }, "Slow products DB query");

      const hasMore = catalogue.hasMore;

      const response = {
        products: productRows, page, pageSize: PAGE_SIZE, total, hasMore,
        totalPages: total == null ? null : Math.ceil(total / PAGE_SIZE),
        groups: productRows.reduce((acc, item) => {
          const key = item.category === "KENYAN_RENTAL_HOUSES" ? "rentals"
            : item.type === "IN_PERSON_SESSION" ? "services" : "marketplace";
          acc[key] = (acc[key] || 0) + 1;
          return acc;
        }, {}),
      };

      if (hasRedis && canCache) {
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
        headers: { "X-Cache": "MISS", "Cache-Control": canCache ? "public, max-age=300, stale-while-revalidate=60" : "public, max-age=30, stale-while-revalidate=30" },
      });
    } catch (dbError) {
      log.error({ error: dbError.message }, "Products DB fetch failed");
      if (hasRedis && canCache) {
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
      throw dbError;
    } finally {
      try { await releaseSlot(rqKey); } catch (e) { log.warn({ err: e }, 'Failed to release request slot'); }
    }
  } catch (error) {
    log.error({ error: error.message }, "Products fetch error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
