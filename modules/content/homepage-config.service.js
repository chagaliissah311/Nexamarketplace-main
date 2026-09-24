// Filesystem-backed homepage configuration.
import fs from 'fs/promises';
import path from 'path';
import redis from '@/lib/redisClient';

const DATA_PATH = path.join(process.cwd(), 'data', 'homepage.json');
const REDIS_KEY = 'cache:homepage:config:v3';
let cachedConfig = null;
let cachePromise = null;

export async function getHomepageConfig() {
  if (cachedConfig) return cachedConfig;
  if (cachePromise) return cachePromise;

  cachePromise = (async () => {
    try {
      const cached = await redis.get(REDIS_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        cachedConfig = parsed;
        return parsed;
      }
    } catch {}

    try {
      const raw = await fs.readFile(DATA_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      cachedConfig = parsed;
      return parsed;
    } catch {
      cachedConfig = {};
      return {};
    }
  })();

  try {
    return await cachePromise;
  } finally {
    cachePromise = null;
  }
}

export function clearHomepageConfigCache() {
  cachedConfig = null;
  cachePromise = null;
}
