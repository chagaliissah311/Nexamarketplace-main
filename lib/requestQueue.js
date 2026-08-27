import { redis, hasRedis } from './redisClient'
import logger from './logger'

const ACQUIRE_SCRIPT = `
local current = tonumber(redis.call('GET', KEYS[1]) or '0')
local max = tonumber(ARGV[1])
if current >= max then return 0 end
current = redis.call('INCR', KEYS[1])
redis.call('PEXPIRE', KEYS[1], ARGV[2])
return current
`

const RELEASE_SCRIPT = `
local current = tonumber(redis.call('GET', KEYS[1]) or '0')
if current <= 1 then redis.call('DEL', KEYS[1]); return 0 end
return redis.call('DECR', KEYS[1])
`

// Fail-fast distributed admission control. Waiting requests must not poll Redis,
// because a saturated database would otherwise create a second Redis storm.
export async function acquireSlot(key, { maxConcurrent = 100, timeoutMs = 10000 } = {}) {
  if (!hasRedis) return { ok: true, degraded: true }
  try {
    const acquired = Number(await redis.eval(
      ACQUIRE_SCRIPT,
      [`semaphore:${key}`],
      [maxConcurrent, Math.max(timeoutMs * 2, 60_000)]
    ))
    return acquired > 0 ? { ok: true } : { ok: false, reason: 'capacity' }
  } catch (error) {
    logger.warn({ err: error }, 'Request admission check failed')
    return process.env.NODE_ENV === 'production'
      ? { ok: false, reason: 'redis-unavailable' }
      : { ok: true, degraded: true }
  }
}

export async function releaseSlot(key) {
  if (!hasRedis) return
  try {
    await redis.eval(RELEASE_SCRIPT, [`semaphore:${key}`], [])
  } catch (error) {
    logger.warn({ err: error }, 'Failed to release request slot')
  }
}
