import { redis } from './redisClient'
import logger from './logger'

// Simple Redis-backed semaphore with optimistic polling queue.
// Acquire: try INCR; if value <= max -> acquired. Otherwise DECR and retry until timeout.

export async function acquireSlot(key, { maxConcurrent = 100, timeoutMs = 10000, pollIntervalMs = 200 } = {}) {
  const counterKey = `semaphore:${key}`;
  const deadline = Date.now() + timeoutMs;
  try {
    while (Date.now() < deadline) {
      const val = await redis.incr(counterKey);
      if (val === 1) {
        // set short TTL to avoid leak if process dies
        await redis.pexpire(counterKey, Math.max(timeoutMs * 2, 60000));
      }

      if (val <= maxConcurrent) {
        return { ok: true };
      }

      // not available, roll-back and wait
      try { await redis.decr(counterKey); } catch (e) { logger.warn({ err: e }, 'Failed to decr semaphore'); }
      await new Promise(r => setTimeout(r, pollIntervalMs));
    }

    return { ok: false, reason: 'timeout' };
  } catch (error) {
    logger.warn({ err: error }, 'Request queue check failed');
    // On Redis error, fail-open in dev, fail-closed in prod
    if (process.env.NODE_ENV !== 'production') return { ok: true, degraded: true };
    return { ok: false, reason: 'redis-unavailable' };
  }
}

export async function releaseSlot(key) {
  const counterKey = `semaphore:${key}`;
  try {
    await redis.decr(counterKey);
  } catch (error) {
    logger.warn({ err: error }, 'Failed to release semaphore');
  }
}
