import { beforeEach, describe, expect, it, vi } from "vitest";

const { redis, hasRedis } = vi.hoisted(() => ({
  redis: { get: vi.fn(), setex: vi.fn(), incr: vi.fn() },
  hasRedis: true,
}));

vi.mock("@/lib/redisClient", () => ({ default: redis, hasRedis }));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ warn: vi.fn() }) } }));

import { getCachedStaySearch, invalidateStaySearchCache } from "@/modules/stays/stay-search-cache.service.js";

describe("stay search Redis cache", () => {
  beforeEach(() => vi.clearAllMocks());

  it("caches search results briefly and reuses an equivalent filter key", async () => {
    redis.get.mockResolvedValueOnce("4").mockResolvedValueOnce(null)
      .mockResolvedValueOnce("4").mockResolvedValueOnce('[{"id":"stay-1"}]');
    const load = vi.fn().mockResolvedValue([{ id: "stay-1" }]);
    const filters = { location: " Nairobi ", amenities: ["Kitchen", "Wi-Fi"], page: 1, pageSize: 24 };

    await expect(getCachedStaySearch(filters, load)).resolves.toEqual([{ id: "stay-1" }]);
    await expect(getCachedStaySearch({ ...filters, location: "nairobi", amenities: ["Wi-Fi", "Kitchen"] }, load))
      .resolves.toEqual([{ id: "stay-1" }]);

    expect(load).toHaveBeenCalledOnce();
    expect(redis.setex).toHaveBeenCalledWith(expect.stringMatching(/^cache:stays:search:v1:4:/), 20, '[{"id":"stay-1"}]');
  });

  it("invalidates existing search keys by advancing the cache version", async () => {
    await invalidateStaySearchCache();
    expect(redis.incr).toHaveBeenCalledWith("cache:stays:search:version");
  });
});
