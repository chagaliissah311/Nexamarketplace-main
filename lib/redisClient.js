import { Redis } from "@upstash/redis";
import logger from './logger'

const url = process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN;

const configured = Boolean(url && token);
let _redis = null;

if (configured) {
  try {
    _redis = new Redis({ url, token });
  } catch (err) {
    logger.warn({ err }, 'Failed to initialize Upstash Redis client; falling back to no-op Redis');
    _redis = null;
  }
} else {
  if (process.env.NODE_ENV === 'production') {
    logger.warn('[redis] UPSTASH_REDIS_REST_URL or UPSTASH_REDIS_REST_TOKEN not configured. Rate limiting and caching will be degraded.');
  }
}

export const hasRedis = configured;

export function createRedis() {
  if (!_redis) {
    return {
      get: async () => null,
      setex: async () => {},
      set: async () => {},
      del: async () => {},
      incr: async () => 1,
      decr: async () => 0,
      ttl: async () => -1,
      pexpire: async () => {},
      ping: async () => null,
      info: async () => null,
      quit: async () => {},
    };
  }
  return _redis;
}

export const redis = createRedis();
export default redis;
