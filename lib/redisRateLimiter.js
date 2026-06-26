import { redis } from "./redisClient";
import logger from "./logger";

export async function checkRateLimit(key, maxRequests = 10, windowMs = 60000) {
  try {
    const windowKey = `ratelimit:${key}`;
    const current = await redis.incr(windowKey);

    if (current === 1) {
      await redis.pexpire(windowKey, windowMs);
    }

    const ttlSeconds = await redis.ttl(windowKey);
    const ttlMs = ttlSeconds > 0 ? ttlSeconds * 1000 : windowMs;

    const remaining = Math.max(0, maxRequests - current);
    const allowed = current <= maxRequests;

    return {
      allowed,
      remaining,
      resetAt: Date.now() + ttlMs,
      limit: maxRequests,
      current,
    };
  } catch (error) {
    logger.error(
      { err: error },
      "🚨 SECURITY: Redis rate limit check failed"
    );

    // 👇 Place your fail-open logic here
    if (process.env.NODE_ENV !== "production") {
      return {
        allowed: true,
        remaining: maxRequests,
        resetAt: Date.now() + windowMs,
        limit: maxRequests,
        current: 0,
        degraded: true,
        error: "Rate limiter unavailable",
      };
    }

    // 🔐 Fail closed in production
    return {
      allowed: false,
      remaining: 0,
      resetAt: Date.now() + windowMs,
      limit: maxRequests,
      current: maxRequests + 1,
      degraded: true,
      error: "Rate limiter unavailable",
    };
  }
}


