import { createHash } from "node:crypto";
import redis, { hasRedis } from "@/lib/redisClient";
import logger from "@/lib/logger";

const CACHE_VERSION_KEY = "cache:stays:search:version";
const CACHE_KEY_PREFIX = "cache:stays:search:v1";
const CACHE_TTL_SECONDS = 20;
const log = logger.child({ module: "stay-search-cache" });

function cacheKey(options, version) {
  const normalized = {
    ...options,
    location: options.location?.trim().toLocaleLowerCase("en") || "",
    amenities: [...(options.amenities || [])].sort(),
  };
  const digest = createHash("sha256").update(JSON.stringify(normalized)).digest("hex");
  return `${CACHE_KEY_PREFIX}:${version}:${digest}`;
}

export async function getCachedStaySearch(options, load) {
  if (!hasRedis) return load();

  const version = String((await redis.get(CACHE_VERSION_KEY)) ?? "0");
  const key = cacheKey(options, version);
  const cached = await redis.get(key);
  if (cached != null) {
    try {
      return typeof cached === "string" ? JSON.parse(cached) : cached;
    } catch (error) {
      log.warn({ err: error, key }, "Ignoring invalid cached stay-search result");
    }
  }

  const result = await load();
  await redis.setex(key, CACHE_TTL_SECONDS, JSON.stringify(result));
  return result;
}

export async function invalidateStaySearchCache() {
  if (hasRedis) await redis.incr(CACHE_VERSION_KEY);
}
