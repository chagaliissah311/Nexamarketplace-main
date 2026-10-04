import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findCategories: vi.fn(),
  upsertCategory: vi.fn(),
  findCampaigns: vi.fn(),
  countCampaigns: vi.fn(),
  groupCampaignDonations: vi.fn(),
  findCampaign: vi.fn(),
  aggregateDonations: vi.fn(),
}));

vi.mock("next/cache", () => ({ unstable_cache: (callback) => callback }));
vi.mock("@/lib/prisma", () => ({
  default: {
    campaignCategory: { findMany: mocks.findCategories, upsert: mocks.upsertCategory },
    campaign: { findMany: mocks.findCampaigns, count: mocks.countCampaigns, findFirst: mocks.findCampaign },
    donation: { groupBy: mocks.groupCampaignDonations, aggregate: mocks.aggregateDonations },
  },
}));

import {
  getPublicCampaignBySlug,
  getPublicCampaignPage,
  getPublicFundraisingCategories,
} from "../../modules/fundraising/public-campaign.service.js";

const campaign = (overrides = {}) => ({
  id: "campaign-1",
  slug: "community-clinic",
  title: "Help our community clinic",
  summary: "Help a rural clinic provide essential care to families.",
  story: "Our clinic serves families across several villages and needs essential equipment to continue providing reliable care.",
  goalAmountCents: 250_000_00n,
  coverImageUrl: "https://images.example.test/clinic.jpg",
  expiresAt: new Date("2030-01-01T00:00:00.000Z"),
  publishedAt: new Date("2026-09-01T00:00:00.000Z"),
  category: { name: "Health" },
  ...overrides,
});

describe("public fundraising campaign reads", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findCategories.mockResolvedValue([{ id: "health", name: "Health", slug: "health" }]);
    mocks.upsertCategory.mockResolvedValue({ id: "health", name: "Health", slug: "health", isActive: true });
    mocks.findCampaigns.mockResolvedValue([campaign()]);
    mocks.countCampaigns.mockResolvedValue(1);
    mocks.groupCampaignDonations.mockResolvedValue([{
      campaignId: "campaign-1",
      _sum: { amountCents: 75_000_00n },
      _count: { _all: 8 },
    }]);
    mocks.findCampaign.mockResolvedValue(campaign({
      categoryId: "health",
      owner: { name: "Amina Otieno", image: null, verificationProfile: { identityStatus: "APPROVED" } },
      _count: { donations: 8 },
    }));
    mocks.aggregateDonations.mockResolvedValue({ _sum: { amountCents: 75_000_00n } });
  });

  it("lists only public active campaigns with confirmed totals and pagination", async () => {
    const result = await getPublicCampaignPage({ query: "clinic", categoryId: "health", page: 2, pageSize: 12 });

    expect(mocks.findCampaigns).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        status: "active",
        categoryId: "health",
        AND: [{ OR: expect.arrayContaining([{ title: expect.objectContaining({ contains: "clinic" }) }]) }],
      }),
      skip: 12,
      take: 12,
    }));
    expect(mocks.groupCampaignDonations).toHaveBeenCalledWith(expect.objectContaining({
      where: { campaignId: { in: ["campaign-1"] }, status: "confirmed" },
    }));
    expect(result).toMatchObject({
      total: 1,
      page: 2,
      pageCount: 1,
      items: [{ goalAmountCents: "25000000", raisedAmountCents: "7500000", donorCount: 8 }],
    });
  });

  it("returns campaign story and organizer verification without exposing private profile fields", async () => {
    const result = await getPublicCampaignBySlug("community-clinic");

    expect(mocks.findCampaign).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ slug: "community-clinic", status: "active" }),
    }));
    expect(result).toMatchObject({
      story: expect.stringContaining("Our clinic serves families"),
      categoryId: "health",
      raisedAmountCents: "7500000",
      donorCount: 8,
      organizer: { name: "Amina Otieno", isVerified: true },
    });
    expect(result).not.toHaveProperty("owner");
  });

  it("returns active categories for discover filters", async () => {
    await expect(getPublicFundraisingCategories()).resolves.toEqual([
      { id: "health", name: "Health", slug: "health" },
    ]);
    expect(mocks.findCategories).toHaveBeenCalledWith(expect.objectContaining({ where: { isActive: true } }));
  });

  it("falls back to default categories when the category table is empty", async () => {
    mocks.findCategories.mockResolvedValueOnce([]);
    await expect(getPublicFundraisingCategories()).resolves.toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "health", name: "Health" }),
      expect.objectContaining({ id: "education", name: "Education" }),
    ]));
  });
});