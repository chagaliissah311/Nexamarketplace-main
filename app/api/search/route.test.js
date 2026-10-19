import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  checkRateLimit,
  productFindMany,
  storeFindMany,
  eventFindMany,
  campaignFindMany,
  contributionFindMany,
  courseUnitFindMany,
} = vi.hoisted(() => ({
  checkRateLimit: vi.fn(),
  productFindMany: vi.fn(),
  storeFindMany: vi.fn(),
  eventFindMany: vi.fn(),
  campaignFindMany: vi.fn(),
  contributionFindMany: vi.fn(),
  courseUnitFindMany: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    product: { findMany: productFindMany },
    store: { findMany: storeFindMany },
    event: { findMany: eventFindMany },
    campaign: { findMany: campaignFindMany },
    contribution: { findMany: contributionFindMany },
    courseUnit: { findMany: courseUnitFindMany },
  },
}));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit }));
vi.mock("@/lib/publicProductVisibility", () => ({ publicProductWhere: { NOT: [] } }));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ error: vi.fn() }) } }));

import { GET } from "@/app/api/search/route.js";

describe("GET /api/search", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkRateLimit.mockResolvedValue({ allowed: true });
    productFindMany.mockResolvedValue([]);
    storeFindMany.mockResolvedValue([]);
    eventFindMany.mockResolvedValue([]);
    campaignFindMany.mockResolvedValue([]);
    contributionFindMany.mockResolvedValue([]);
    courseUnitFindMany.mockResolvedValue([]);
  });

  it("searches listings and nearby vendors using a normalized location", async () => {
    productFindMany
      .mockResolvedValueOnce([{ id: "listing_1", name: "DJ for weddings" }])
      .mockResolvedValueOnce([]);
    storeFindMany.mockResolvedValueOnce([]);
    eventFindMany.mockResolvedValueOnce([{
      id: "event_1",
      title: "DJ night",
      slug: "dj-night",
      audition: null,
      store: { id: "store_1", name: "Eldoret DJs", town: "Eldoret" },
    }]);

    const response = await GET(new Request("http://localhost/api/search?q=DJs%20around%20Eldore"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.location).toBe("Eldoret");
    expect(body.results.products).toEqual([{ id: "listing_1", name: "DJ for weddings", kind: "listing" }]);
    expect(body.results.events).toEqual([expect.objectContaining({ title: "DJ night", store: expect.objectContaining({ name: "Eldoret DJs" }) })]);
    expect(body.results.stores).toEqual([{ id: "store_1", name: "Eldoret DJs", town: "Eldoret" }]);
    expect(body.total).toBe(3);

    const productWhere = productFindMany.mock.calls[0][0].where;
    expect(JSON.stringify(productWhere)).toContain('"dj"');
    expect(JSON.stringify(productWhere)).toContain("Eldoret");
    expect(JSON.stringify(storeFindMany.mock.calls[0][0].where)).toContain("Eldoret");
  });

  it("returns a retry hint when the search rate limit is reached", async () => {
    checkRateLimit.mockResolvedValue({ allowed: false, resetAt: Date.now() + 5000 });

    const response = await GET(new Request("http://localhost/api/search?q=books"));

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBeTruthy();
    expect(productFindMany).not.toHaveBeenCalled();
  });

  it("skips database work for queries shorter than two characters", async () => {
    const response = await GET(new Request("http://localhost/api/search?q=d"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.total).toBe(0);
    expect(checkRateLimit).not.toHaveBeenCalled();
    expect(productFindMany).not.toHaveBeenCalled();
    expect(eventFindMany).not.toHaveBeenCalled();
  });

  it("returns events and their vendor stores for an event-only search", async () => {
    const vendor = { id: "store_event", name: "Nexa Events", town: "Nairobi" };
    eventFindMany.mockResolvedValueOnce([{
      id: "event_2",
      title: "Live music night",
      slug: "live-music-night",
      audition: null,
      store: vendor,
    }]);

    const response = await GET(new Request("http://localhost/api/search?q=events"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.results.events).toHaveLength(1);
    expect(body.results.stores).toEqual([vendor]);
    expect(body.results.products).toEqual([]);
    expect(body.total).toBe(2);
    expect(eventFindMany).toHaveBeenCalled();
    expect(productFindMany).not.toHaveBeenCalled();
    expect(storeFindMany).not.toHaveBeenCalled();
  });
});
