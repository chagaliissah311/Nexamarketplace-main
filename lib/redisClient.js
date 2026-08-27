import { Redis } from "@upstash/redis";
import logger from './logger.js'

const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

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

// Reflect successful initialization, not merely the presence of environment variables.
export const hasRedis = Boolean(_redis);

/**
 * Wrapper to normalize Upstash Redis API to standard Redis API
 */
class RedisWrapper {
  constructor(client) {
    this.client = client;
  }

  async get(key) {
    if (!this.client) return null;
    try {
      return await this.client.get(key);
    } catch (err) {
      logger.warn({ err: err.message, key }, 'Redis GET error');
      return null;
    }
  }

  async set(key, value, options = {}) {
    if (!this.client) return;
    try {
      if (options.ex) {
        // SET with expiration
        await this.client.setex(key, options.ex, value);
      } else {
        await this.client.set(key, value);
      }
    } catch (err) {
      logger.warn({ err: err.message, key }, 'Redis SET error');
    }
  }

  async setex(key, seconds, value) {
    if (!this.client) return;
    try {
      await this.client.setex(key, seconds, value);
    } catch (err) {
      logger.warn({ err: err.message, key }, 'Redis SETEX error');
    }
  }

  async del(...keys) {
    if (!this.client) return 0;
    try {
      return await this.client.del(...keys);
    } catch (err) {
      logger.warn({ err: err.message, keys }, 'Redis DEL error');
      return 0;
    }
  }

  async incr(key) {
    if (!this.client) return 1;
    try {
      return await this.client.incr(key);
    } catch (err) {
      logger.warn({ err: err.message, key }, 'Redis INCR error');
      return 1;
    }
  }

  async decr(key) {
    if (!this.client) return 0;
    try {
      return await this.client.decr(key);
    } catch (err) {
      logger.warn({ err: err.message, key }, 'Redis DECR error');
      return 0;
    }
  }

  async ttl(key) {
    if (!this.client) return -1;
    try {
      return await this.client.ttl(key);
    } catch (err) {
      logger.warn({ err: err.message, key }, 'Redis TTL error');
      return -1;
    }
  }

  async pexpire(key, milliseconds) {
    if (!this.client) return;
    try {
      await this.client.pexpire(key, milliseconds);
    } catch (err) {
      logger.warn({ err: err.message, key }, 'Redis PEXPIRE error');
    }
  }

  async ping() {
    if (!this.client) return null;
    try {
      return await this.client.ping();
    } catch (err) {
      logger.warn({ err: err.message }, 'Redis PING error');
      return null;
    }
  }

  async hset(key, data) {
    if (!this.client) return;
    try {
      // Upstash requires field-value pairs
      const fields = [];
      for (const [k, v] of Object.entries(data)) {
        fields.push(k, String(v));
      }
      await this.client.hset(key, ...fields);
    } catch (err) {
      logger.warn({ err: err.message, key }, 'Redis HSET error');
    }
  }

  async hgetall(key) {
    if (!this.client) return null;
    try {
      return await this.client.hgetall(key);
    } catch (err) {
      logger.warn({ err: err.message, key }, 'Redis HGETALL error');
      return null;
    }
  }

  async sadd(key, ...members) {
    if (!this.client) return 0;
    try {
      return await this.client.sadd(key, ...members);
    } catch (err) {
      logger.warn({ err: err.message, key }, 'Redis SADD error');
      return 0;
    }
  }

  async smembers(key) {
    if (!this.client) return [];
    try {
      return await this.client.smembers(key);
    } catch (err) {
      logger.warn({ err: err.message, key }, 'Redis SMEMBERS error');
      return [];
    }
  }

  async zadd(key, options) {
    if (!this.client) return 0;
    try {
      // Upstash expects { score, member } format
      if (typeof options === 'object' && options.score !== undefined && options.member !== undefined) {
        return await this.client.zadd(key, { score: options.score, member: options.member });
      }
      return 0;
    } catch (err) {
      logger.warn({ err: err.message, key }, 'Redis ZADD error');
      return 0;
    }
  }

  async zrange(key, start, stop) {
    if (!this.client) return [];
    try {
      return await this.client.zrange(key, start, stop);
    } catch (err) {
      logger.warn({ err: err.message, key }, 'Redis ZRANGE error');
      return [];
    }
  }

  async eval(script, keys = [], args = []) {
    if (!this.client) throw new Error('Redis unavailable');
    return this.client.eval(script, keys, args.map(String));
  }

  async zpopmin(key, count = 1) {
    if (!this.client) return [];
    try {
      return await this.client.zpopmin(key, count);
    } catch (err) {
      logger.warn({ err: err.message, key }, 'Redis ZPOPMIN error');
      throw err;
    }
  }

  async zcard(key) {
    if (!this.client) return 0;
    try {
      return await this.client.zcard(key);
    } catch (err) {
      logger.warn({ err: err.message, key }, 'Redis ZCARD error');
      return 0;
    }
  }

  async zrem(key, member) {
    if (!this.client) return 0;
    try {
      return await this.client.zrem(key, member);
    } catch (err) {
      logger.warn({ err: err.message, key }, 'Redis ZREM error');
      return 0;
    }
  }

  async lpush(key, ...values) {
    if (!this.client) return 0;
    try {
      return await this.client.lpush(key, ...values);
    } catch (err) {
      logger.warn({ err: err.message, key }, 'Redis LPUSH error');
      return 0;
    }
  }

  async lrange(key, start, stop) {
    if (!this.client) return [];
    try {
      return await this.client.lrange(key, start, stop);
    } catch (err) {
      logger.warn({ err: err.message, key }, 'Redis LRANGE error');
      return [];
    }
  }

  async info(section) {
    if (!this.client) return null;
    try {
      return await this.client.info(section);
    } catch (err) {
      logger.warn({ err: err.message }, 'Redis INFO error');
      return null;
    }
  }

  async quit() {
    // Upstash REST client doesn't need explicit quit
    return;
  }
}

function createRedis() {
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
      eval: async () => { throw new Error('Redis unavailable'); },
      ping: async () => null,
      hset: async () => {},
      hgetall: async () => null,
      sadd: async () => 0,
      smembers: async () => [],
      zadd: async () => 0,
      zrange: async () => [],
      zpopmin: async () => [],
      zcard: async () => 0,
      zrem: async () => 0,
      lpush: async () => 0,
      lrange: async () => [],
      info: async () => null,
      quit: async () => {},
    };
  }
  return new RedisWrapper(_redis);
}

export const redis = createRedis();
export default redis;
