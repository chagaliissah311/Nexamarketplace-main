import { beforeEach, describe, expect, it, vi } from "vitest";

const { prisma } = vi.hoisted(() => ({
  prisma: {
    product: { findMany: vi.fn() },
    store: { findMany: vi.fn() },
    event: { findMany: vi.fn() },
    campaign: { findMany: vi.fn() },
    contribution: { findMany: vi.fn() },
    courseUnit: { findMany: vi.fn() },
  },
}));

vi.mock("@/lib/prisma", () => ({ default: prisma }));
vi.mock("@/lib/publicProductVisibility", () => ({ publicProductWhere: { NOT: [] } }));

import { searchMarketplaceRecords } from "@/modules/search/index.js";

describe("marketplace search queries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const model of Object.values(prisma)) model.findMany.mockResolvedValue([]);
  });

  it("preserves listing, rental, and vendor matching filters", async () => {
    const result = await searchMarketplaceRecords({
      query: "DJs around Eldore",
      terms: ["dj"],
      location: "Eldoret",
      category: "",
      type: "",
      price: {},
      available: false,
      storeName: "",
      eventSearch: false,
      shouldSearchOthers: true,
    });

    expect(result).toEqual({
      products: [],
      rentals: [],
      stores: [],
      events: [],
      campaigns: [],
      contributions: [],
      courseUnits: [],
    });
    const productWhere = prisma.product.findMany.mock.calls[0][0].where;
    expect(JSON.stringify(productWhere)).toContain('"dj"');
    expect(JSON.stringify(productWhere)).toContain("Eldoret");
    expect(productWhere.NOT).toContainEqual({ category: "KENYAN_RENTAL_HOUSES" });
    expect(JSON.stringify(prisma.store.findMany.mock.calls[0][0].where)).toContain("Eldoret");
    expect(prisma.product.findMany).toHaveBeenCalledTimes(2);
  });

  it("keeps event-only searches from querying products and vendor campaigns", async () => {
    await searchMarketplaceRecords({
      query: "auditions",
      terms: [],
      location: "",
      category: "",
      type: "",
      price: {},
      available: false,
      storeName: "",
      eventSearch: true,
      shouldSearchOthers: true,
    });

    expect(prisma.product.findMany).not.toHaveBeenCalled();
    expect(prisma.store.findMany).not.toHaveBeenCalled();
    expect(prisma.campaign.findMany).not.toHaveBeenCalled();
    expect(prisma.event.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ audition: { is: { status: "OPEN" } } }),
      take: 8,
    }));
  });
});
