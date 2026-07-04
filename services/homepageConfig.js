import fs from 'fs/promises';
import path from 'path';

const DATA_PATH = path.join(process.cwd(), 'app', '(public)', 'data', 'homepage.json');

export async function getHomepageConfig() {
  try {
    const raw = await fs.readFile(DATA_PATH, 'utf8');
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export function clearHomepageConfigCache() {
  // No-op: cache removed to prevent stale data
}
