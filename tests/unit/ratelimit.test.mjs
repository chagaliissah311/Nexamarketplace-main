import { beforeEach, describe, expect, it, vi } from 'vitest';

const windows = new Map();

vi.mock('../../lib/redisClient.js', () => ({
  hasRedis: true,
  redis: {
    eval: vi.fn(async (_script, [key], [windowMs]) => {
      const current = windows.get(key) || { count: 0, expiresAt: Date.now() + Number(windowMs) };
      current.count += 1;
      windows.set(key, current);
      return [current.count, Math.max(0, current.expiresAt - Date.now())];
    }),
    incr: vi.fn(async (key) => {
      const current = windows.get(key) || { count: 0, expiresAt: Date.now() + 60000 };
      current.count += 1;
      windows.set(key, current);
      return current.count;
    }),
    pexpire: vi.fn(async (key, windowMs) => {
      const current = windows.get(key) || { count: 0, expiresAt: Date.now() + windowMs };
      current.expiresAt = Date.now() + windowMs;
      windows.set(key, current);
    }),
    ttl: vi.fn(async (key) => {
      const current = windows.get(key);
      return current ? Math.ceil(Math.max(0, (current.expiresAt || Date.now()) - Date.now()) / 1000) : -2;
    }),
    pttl: vi.fn(async (key) => {
      const current = windows.get(key);
      return Math.max(0, (current?.expiresAt || Date.now()) - Date.now());
    }),
  },
}));

const { checkRateLimit } = await import('../../lib/redisRateLimiter.js');

describe('checkRateLimit', () => {
  beforeEach(() => {
    windows.clear();
  });

  it('allows requests within the limit', async () => {
    const key = 'unit-test-ratelimit-allow';

    await expect(checkRateLimit(key, 3, 60000)).resolves.toMatchObject({ allowed: true });
    await expect(checkRateLimit(key, 3, 60000)).resolves.toMatchObject({ allowed: true });
    await expect(checkRateLimit(key, 3, 60000)).resolves.toMatchObject({ allowed: true });
  });

  it('blocks requests past the limit', async () => {
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const key = 'unit-test-ratelimit-block';

    try {
      await expect(checkRateLimit(key, 3, 60000)).resolves.toMatchObject({ allowed: true });
      await expect(checkRateLimit(key, 3, 60000)).resolves.toMatchObject({ allowed: true });
      await expect(checkRateLimit(key, 3, 60000)).resolves.toMatchObject({ allowed: true });
      await expect(checkRateLimit(key, 3, 60000)).resolves.toMatchObject({ allowed: false });
    } finally {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });

  it('bypasses rate limiting during local development', async () => {
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';

    try {
      const first = await checkRateLimit('unit-test-ratelimit-dev', 1, 60000);
      const second = await checkRateLimit('unit-test-ratelimit-dev', 1, 60000);

      expect(first.allowed).toBe(true);
      expect(second.allowed).toBe(true);
    } finally {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });
});
