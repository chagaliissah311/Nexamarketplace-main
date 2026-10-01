import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ redis: { eval: vi.fn() }, hasRedis: false, logger: { error: vi.fn() } }));
vi.mock("@/lib/redisClient", () => ({ redis: mocks.redis, hasRedis: mocks.hasRedis }));
vi.mock("@/lib/logger", () => ({ default: mocks.logger }));
import { checkRateLimit } from "@/lib/redisRateLimiter";

afterEach(() => vi.unstubAllEnvs());

describe("fail-closed rate limits", () => {
  it("blocks protected requests when Redis is unavailable in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await expect(checkRateLimit("fundraising-payment:test", 5, 60_000, { failClosed: true }))
      .resolves.toMatchObject({ allowed: false, status: 503, degraded: true });
  });

  it("preserves the existing fail-open behavior for non-critical callers", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await expect(checkRateLimit("marketplace-read:test", 5, 60_000))
      .resolves.toMatchObject({ allowed: true, degraded: true });
  });

  it("continues to bypass Redis during local tests", async () => {
    vi.stubEnv("NODE_ENV", "test");
    await expect(checkRateLimit("fundraising:test", 5, 60_000, { failClosed: true }))
      .resolves.toMatchObject({ allowed: true, degraded: true });
  });
});
