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
    storeFindMany.mockResolvedValueOnce([{ id: "store_1", name: "Eldoret DJs" }]);

    const response = await GET(new Request("http://localhost/api/search?q=DJs%20around%20Eldore"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.location).toBe("Eldoret");
    expect(body.results.products).toEqual([{ id: "listing_1", name: "DJ for weddings", kind: "listing" }]);
    expect(body.results.stores).toEqual([{ id: "store_1", name: "Eldoret DJs" }]);
    expect(body.total).toBe(2);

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
});
