import { redis, hasRedis } from "./redisClient";
import logger from "./logger";

const FIXED_WINDOW_SCRIPT = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('PTTL', KEYS[1])
return { current, ttl }
`;

export async function checkRateLimit(key, maxRequests = 10, windowMs = 60000, { failClosed = false } = {}) {
  if (process.env.NODE_ENV !== 'production') {
    return {
      allowed: true,
      remaining: maxRequests,
      resetAt: Date.now() + windowMs,
      limit: maxRequests,
      current: 0,
      degraded: true,
      error: 'Rate limiter bypassed outside production',
    };
  }

  if (!hasRedis) {
    if (failClosed) return { allowed: false, status: 503, remaining: 0, resetAt: Date.now() + windowMs, limit: maxRequests, current: 0, degraded: true, error: "Rate limiter unavailable" };
    return {
      allowed: true,
      remaining: maxRequests,
      resetAt: Date.now() + windowMs,
      limit: maxRequests,
      current: 0,
      degraded: true,
      error: 'Rate limiter unavailable',
    };
  }

  try {
    const windowKey = `ratelimit:${key}`;
    const result = await redis.eval(FIXED_WINDOW_SCRIPT, [windowKey], [windowMs]);
    const current = Number(result?.[0] || 0);
    const returnedTtl = Number(result?.[1] || windowMs);
    const ttlMs = returnedTtl > 0 ? returnedTtl : windowMs;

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

  if (failClosed) return { allowed: false, status: 503, remaining: 0, resetAt: Date.now() + windowMs, limit: maxRequests, current: 0, degraded: true, error: "Rate limiter unavailable" };

  // Non-critical application callers retain the existing fail-open behavior.
  // Rate limiting is a defense-in-depth layer; the primary enforcement (auth, validation)
  // still applies. Each failed check is logged for post-incident review.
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
}


