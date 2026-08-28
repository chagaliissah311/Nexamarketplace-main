// Filesystem-backed homepage configuration.
import fs from 'fs/promises';
import path from 'path';

const DATA_PATH = path.join(process.cwd(), 'app', '(public)', 'data', 'homepage.json');
let cachedConfig = null;
let cachePromise = null;

export async function getHomepageConfig() {
  if (cachedConfig) return cachedConfig;
  if (cachePromise) return cachePromise;

  cachePromise = (async () => {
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
