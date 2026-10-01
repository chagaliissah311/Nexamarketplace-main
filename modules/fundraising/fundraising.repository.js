import prisma from "@/lib/prisma";

const DEFAULT_FUNDRAISING_CATEGORIES = [
  { id: "health", name: "Health", slug: "health" },
  { id: "education", name: "Education", slug: "education" },
  { id: "emergency", name: "Emergency", slug: "emergency" },
  { id: "community", name: "Community", slug: "community" },
  { id: "environment", name: "Environment", slug: "environment" },
  { id: "livelihoods", name: "Livelihoods", slug: "livelihoods" },
];

const campaignActionSelect = {
  id: true,
  ownerId: true,
  beneficiaryId: true,
  categoryId: true,
  title: true,
  slug: true,
  summary: true,
  story: true,
  goalAmountCents: true,
  currency: true,
  coverImageUrl: true,
  beneficiaryPhotoUrl: true,
  status: true,
  moderationNote: true,
  expiresAt: true,
  createdAt: true,
  updatedAt: true,
};

export function createFundraisingAuditLog(data) {
  return prisma.auditLog.create({ data });
}

export async function findFundraisingCampaignCategory(id) {
  const existing = await prisma.campaignCategory.findUnique({ where: { id }, select: { id: true, isActive: true } });
  if (existing) return existing;

  const fallback = DEFAULT_FUNDRAISING_CATEGORIES.find((category) => category.id === id);
  if (!fallback) return null;

  const row = await prisma.campaignCategory.upsert({
    where: { id: fallback.id },
    update: { name: fallback.name, slug: fallback.slug, isActive: true },
    create: { id: fallback.id, name: fallback.name, slug: fallback.slug, isActive: true },
    select: { id: true, isActive: true },
  });

  return row;
}

export function findFundraisingCampaignUser(id) {
  return prisma.user.findUnique({ where: { id }, select: { id: true } });
}

export function createFundraisingCampaign(data) {
  return prisma.campaign.create({ data, select: campaignActionSelect });
}

export function findFundraisingCampaignForOwner(id, ownerId) {
  return prisma.campaign.findFirst({ where: { id, ownerId }, select: campaignActionSelect });
}

export function findFundraisingCampaignBySlugForOwner(slug, ownerId) {
  return prisma.campaign.findFirst({ where: { slug, ownerId }, select: { id: true, ownerId: true, status: true } });
}

export async function updateFundraisingCampaignIfStatus(id, ownerId, currentStatus, data) {
  const result = await prisma.campaign.updateMany({ where: { id, ownerId, status: currentStatus }, data });
  if (result.count !== 1) return null;
  return prisma.campaign.findFirst({ where: { id, ownerId }, select: campaignActionSelect });
}

export async function submitFundraisingCampaignForReview(id, ownerId) {
  const result = await prisma.campaign.updateMany({
    where: { id, ownerId, status: "draft" },
    data: { status: "pending_review", publishedAt: new Date() },
  });
  if (result.count !== 1) return null;
  return prisma.campaign.findFirst({ where: { id, ownerId }, select: campaignActionSelect });
}

export function listFundraisingCampaignModerationQueue(status = "pending_review") {
  return prisma.campaign.findMany({
    where: status ? { status } : { status: { in: ["pending_review", "draft", "active", "rejected"] } },
    orderBy: [{ status: "asc" }, { createdAt: "asc" }],
    take: 100,
    select: {
      id: true, ownerId: true, beneficiaryId: true, title: true, slug: true, summary: true, story: true,
      goalAmountCents: true, coverImageUrl: true, status: true, moderationNote: true, createdAt: true,
      owner: { select: { id: true, name: true, email: true } },
    },
  });
}

export async function moderateFundraisingCampaignIfPending(id, data) {
  const result = await prisma.campaign.updateMany({ where: { id, status: "pending_review" }, data });
  if (result.count !== 1) return null;
  return prisma.campaign.findUnique({ where: { id }, select: campaignActionSelect });
}

export function findFundraisingCampaignForPayoutRequest(id, ownerId) {
  return prisma.campaign.findFirst({
    where: { id, ownerId, status: { in: ["active", "completed"] } },
    select: { id: true, ownerId: true, beneficiaryId: true, status: true },
  });
}
