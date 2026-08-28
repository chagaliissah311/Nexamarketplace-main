import redis from './redisClient';
import logger from './logger';

const log = logger.child({ module: 'cache' });

// Cache TTLs (in seconds)
const CACHE_TTLS = {
  PRODUCT_DETAILS: 300,      // 5 min
  PRODUCT_BROWSE: 600,       // 10 min
  STORE_PRODUCTS: 600,       // 10 min
  STOREFRONT: 1800,          // 30 min
  CATEGORY_LIST: 3600,       // 1 hour
};

// Track cache keys by logical tag (set) so we can invalidate by tag.
export async function addCacheKey(tag, key) {
  try {
    if (!redis || !redis.sadd) return;
    await redis.sadd(tag, key);
  } catch (err) {
    log.warn({ err: err.message }, 'Failed to add cache key to tag set');
  }
}

export async function invalidateCacheTag(tag) {
  try {
    if (!redis || !redis.smembers) return;
    const members = await redis.smembers(tag);
    if (!members || members.length === 0) return;
    const pipelineDeletes = members.map((k) => redis.del(k));
    await Promise.all(pipelineDeletes);
    // clear the tracking set
    try {
      await redis.del(tag);
    } catch {}
    log.info({ tag, deleted: members.length }, 'Invalidated cache tag');
  } catch (err) {
    log.warn({ err: err.message }, 'Failed to invalidate cache tag');
  }
}

/**
 * Get or set cache with automatic TTL and tag tracking
 */
export async function getCached(key, fetchFn, options = {}) {
  const { ttl = 300, tag = null } = options;
  
  if (!redis) {
    // Redis not available, just call the function
    return fetchFn();
  }

  try {
    // Try to get from cache
    const cached = await redis.get(key);
    if (cached) {
      log.debug({ key }, 'Cache hit');
      return JSON.parse(cached);
    }
  } catch (err) {
    log.warn({ err: err.message, key }, 'Cache get error');
  }

  // Cache miss, fetch data
  const data = await fetchFn();

  // Store in cache
  try {
    await redis.setex(key, ttl, JSON.stringify(data));
    if (tag) {
      await addCacheKey(tag, key);
    }
    log.debug({ key, ttl }, 'Cached data');
  } catch (err) {
    log.warn({ err: err.message, key }, 'Cache set error');
  }

  return data;
}

/**
 * Cache product details
 */
export async function getCachedProductDetails(productId, fetchFn) {
  const key = `product:${productId}`;
  return getCached(key, fetchFn, { 
    ttl: CACHE_TTLS.PRODUCT_DETAILS,
    tag: 'products'
  });
}

export async function invalidateProductDetails(productId) {
  if (!productId || !redis?.del) return;
  try {
    await redis.del(`product:${productId}`);
  } catch (err) {
    log.warn({ err: err.message, productId }, 'Failed to invalidate product details');
  }
}

/**
 * Cache products by category
 */
export async function getCachedProductsByCategory(category, fetchFn) {
  const key = `category:${category.toLowerCase()}`;
  return getCached(key, fetchFn, { 
    ttl: CACHE_TTLS.PRODUCT_BROWSE,
    tag: 'products'
  });
}

/**
 * Cache store products
 */
export async function getCachedStoreProducts(storeId, page = 1, fetchFn) {
  const key = `store:${storeId}:products:${page}`;
  return getCached(key, fetchFn, { 
    ttl: CACHE_TTLS.STORE_PRODUCTS,
    tag: `store:${storeId}`
  });
}

/**
 * Cache store dashboard
 */
export async function getCachedStoreDashboard(storeId, fetchFn) {
  const key = `store:${storeId}:dashboard:v2`;
  return getCached(key, fetchFn, { 
    ttl: CACHE_TTLS.STOREFRONT,
    tag: `store:${storeId}`
  });
}

/**
 * Invalidate all product caches
 */
export async function invalidateProductCache() {
  await invalidateCacheTag('products');
}

/**
 * Invalidate specific store cache
 */
export async function invalidateStoreCache(storeId) {
  await invalidateCacheTag(`store:${storeId}`);
}

const cache = { 
  addCacheKey, 
  invalidateCacheTag,
  getCached,
  getCachedProductDetails,
  getCachedProductsByCategory,
  getCachedStoreProducts,
  getCachedStoreDashboard,
  invalidateProductCache,
  invalidateStoreCache,
  CACHE_TTLS
};
export default cache;
