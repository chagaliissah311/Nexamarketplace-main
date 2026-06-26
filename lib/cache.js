import redis from './redisClient';
import logger from './logger';

const log = logger.child({ module: 'cache' });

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

const cache = { addCacheKey, invalidateCacheTag };
export default cache;
