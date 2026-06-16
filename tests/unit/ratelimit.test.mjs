import { describe, it, expect, beforeEach } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ratelimit = await import(join(__dirname, '..', '..', 'lib', 'ratelimit.js'));
const { checkRateLimit, rateLimitMap } = ratelimit;

describe('checkRateLimit', () => {
  beforeEach(() => {
    if (typeof rateLimitMap?.clear === 'function') {
      rateLimitMap.clear();
    }
  });

  it('allows requests within the limit', () => {
    const key = 'unit-test-ratelimit-allow';
    expect(checkRateLimit(key, 3, 60000).allowed).toBe(true);
    expect(checkRateLimit(key, 3, 60000).allowed).toBe(true);
    expect(checkRateLimit(key, 3, 60000).allowed).toBe(true);
  });

  it('blocks requests past the limit', () => {
    const key = 'unit-test-ratelimit-block';
    expect(checkRateLimit(key, 3, 60000).allowed).toBe(true);
    expect(checkRateLimit(key, 3, 60000).allowed).toBe(true);
    expect(checkRateLimit(key, 3, 60000).allowed).toBe(true);
    expect(checkRateLimit(key, 3, 60000).allowed).toBe(false);
  });
});
