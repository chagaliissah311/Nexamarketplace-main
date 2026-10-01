import { unstable_cache } from "next/cache";
import prisma from "@/lib/prisma";
import { FUNDRAISING_CAMPAIGNS_TAG, FUNDRAISING_DISCOVER_TAG, fundraisingCampaignTag } from "./public-campaign.cache.js";

export { FUNDRAISING_CAMPAIGNS_TAG, FUNDRAISING_DISCOVER_TAG, fundraisingCampaignTag } from "./public-campaign.cache.js";

const REVALIDATE_SECONDS = 300;

const DEFAULT_FUNDRAISING_CATEGORIES = [
  { id: "health", name: "Health", slug: "health" },
  { id: "education", name: "Education", slug: "education" },
  { id: "emergency", name: "Emergency", slug: "emergency" },
  { id: "community", name: "Community", slug: "community" },
  { id: "environment", name: "Environment", slug: "environment" },
  { id: "livelihoods", name: "Livelihoods", slug: "livelihoods" },
];

const getCachedCategories = unstable_cache(
  async () => {
    const categories = await prisma.campaignCategory.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, slug: true },
    });

    if (categories.length > 0) return categories;

    await Promise.all(DEFAULT_FUNDRAISING_CATEGORIES.map((category) => prisma.campaignCategory.upsert({
      where: { id: category.id },
      update: { name: category.name, slug: category.slug, isActive: true },
      create: { id: category.id, name: category.name, slug: category.slug, isActive: true },
    })));

    return DEFAULT_FUNDRAISING_CATEGORIES;
  },
  ["fundraising-active-categories"],
  { revalidate: REVALIDATE_SECONDS, tags: [FUNDRAISING_DISCOVER_TAG] },
);

const getCachedCampaignPage = unstable_cache(
  async ({ query, categoryId, page, pageSize }) => {
    const where = {
      status: "active",
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      ...(categoryId ? { categoryId } : {}),
      ...(query ? {
        AND: [{
          OR: [
            { title: { contains: query, mode: "insensitive" } },
            { summary: { contains: query, mode: "insensitive" } },
            { slug: { contains: query, mode: "insensitive" } },
          ],
        }],
      } : {}),
    };
    const [campaigns, total] = await Promise.all([
      prisma.campaign.findMany({
        where,
        orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          slug: true,
          title: true,
          summary: true,
          goalAmountCents: true,
          coverImageUrl: true,
          expiresAt: true,
          publishedAt: true,
          category: { select: { name: true } },
        },
      }),
      prisma.campaign.count({ where }),
    ]);

    const donationTotals = campaigns.length
      ? await prisma.donation.groupBy({
        by: ["campaignId"],
        where: { campaignId: { in: campaigns.map(({ id }) => id) }, status: "confirmed" },
        _sum: { amountCents: true },
        _count: { _all: true },
      })
      : [];
    const totalsByCampaign = new Map(donationTotals.map((row) => [row.campaignId, row]));
    const items = campaigns.map((campaign) => {
      const totalRow = totalsByCampaign.get(campaign.id);
      return {
        ...campaign,
        goalAmountCents: campaign.goalAmountCents.toString(),
        raisedAmountCents: (totalRow?._sum.amountCents ?? 0n).toString(),
        donorCount: totalRow?._count._all ?? 0,
      };
    });

    return { items, total, page, pageSize, pageCount: Math.ceil(total / pageSize) };
  },
  ["fundraising-public-campaign-page"],
  { revalidate: REVALIDATE_SECONDS, tags: [FUNDRAISING_CAMPAIGNS_TAG, FUNDRAISING_DISCOVER_TAG] },
);

async function readPublicCampaignBySlug(slug) {
  const campaign = await prisma.campaign.findFirst({
      where: {
        slug,
        status: "active",
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      select: {
        id: true,
        ownerId: true,
        slug: true,
        categoryId: true,
        title: true,
        summary: true,
        story: true,
        beneficiaryPhotoUrl: true,
        goalAmountCents: true,
        coverImageUrl: true,
        expiresAt: true,
        publishedAt: true,
        category: { select: { name: true } },
        owner: {
          select: {
            name: true,
            image: true,
            verificationProfile: { select: { identityStatus: true } },
          },
        },
        _count: { select: { donations: { where: { status: "confirmed" } } } },
      },
  });
  if (!campaign) return null;

  const totals = await prisma.donation.aggregate({
    where: { campaignId: campaign.id, status: "confirmed" },
    _sum: { amountCents: true, platformFeeCents: true, providerFeeCents: true, beneficiaryAmountCents: true },
  });

  const { owner, _count, ...publicCampaign } = campaign;
  return {
    ...publicCampaign,
    goalAmountCents: campaign.goalAmountCents.toString(),
    raisedAmountCents: (totals._sum.amountCents ?? 0n).toString(),
    transparency: {
      totalGiftCents: (totals._sum.amountCents ?? 0n).toString(),
      platformFeeCents: (totals._sum.platformFeeCents ?? 0n).toString(),
      providerFeeCents: (totals._sum.providerFeeCents ?? 0n).toString(),
      beneficiaryAmountCents: (totals._sum.beneficiaryAmountCents ?? 0n).toString(),
    },
    donorCount: _count.donations,
    organizer: {
      name: owner.name,
      image: owner.image,
      isVerified: owner.verificationProfile?.identityStatus === "APPROVED",
    },
    category: campaign.category?.name ?? "Community",
  };
}

export async function getPublicFundraisingCategories() {
  return getCachedCategories();
}

export async function getPublicCampaignPage({ query = "", categoryId = null, page = 1, pageSize = 12 } = {}) {
  const safePage = Number.isInteger(page) ? Math.max(1, page) : 1;
  const safePageSize = Number.isInteger(pageSize) ? Math.min(24, Math.max(1, pageSize)) : 12;
  return getCachedCampaignPage({
    query: query.trim().slice(0, 100),
    categoryId: categoryId || null,
    page: safePage,
    pageSize: safePageSize,
  });
}

export async function getFeaturedPublicCampaigns() {
  const { items } = await getPublicCampaignPage({ page: 1, pageSize: 24 });
  return [...items]
    .sort((a, b) => Number(b.raisedAmountCents) - Number(a.raisedAmountCents))
    .slice(0, 4);
}

export async function getPublicCampaignBySlug(slug) {
  const getCachedCampaign = unstable_cache(
    readPublicCampaignBySlug,
    ["fundraising-public-campaign-detail"],
    { revalidate: REVALIDATE_SECONDS, tags: [FUNDRAISING_CAMPAIGNS_TAG, fundraisingCampaignTag(slug)] },
  );
  return getCachedCampaign(slug);
}
