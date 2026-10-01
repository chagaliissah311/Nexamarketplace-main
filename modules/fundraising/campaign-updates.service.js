import { randomUUID } from "node:crypto";
import { z } from "zod";
import { revalidateTag, unstable_cache } from "next/cache";
import prisma from "@/lib/prisma";
import { appendFundraisingAuditLog } from "./fundraising.service.js";
import { queueFundraisingCampaignUpdateNotification } from "./donation-events.service.js";
import { FUNDRAISING_CAMPAIGNS_TAG } from "./public-campaign.cache.js";

const updateInput = z.object({
  title: z.string().trim().min(3).max(120),
  body: z.string().trim().min(10).max(5000),
}).strict();

const getCachedPublicCampaignUpdates = unstable_cache(async (slug) => {
  const campaign = await prisma.campaign.findFirst({ where: { slug, status: "active" }, select: { id: true } });
  if (!campaign) return null;
  return prisma.campaignUpdate.findMany({
    where: { campaignId: campaign.id }, orderBy: { createdAt: "desc" }, take: 30,
    select: { id: true, title: true, body: true, createdAt: true, author: { select: { name: true } } },
  });
}, ["fundraising-public-campaign-updates"], { revalidate: 60, tags: [FUNDRAISING_CAMPAIGNS_TAG] });

export function listPublicFundraisingCampaignUpdates(slug) {
  return getCachedPublicCampaignUpdates(slug);
}

export async function createFundraisingCampaignUpdate(actorId, slug, input) {
  const parsed = updateInput.parse(input);
  const update = await prisma.$transaction(async (tx) => {
    const campaign = await tx.campaign.findFirst({ where: { slug, ownerId: actorId }, select: { id: true, status: true } });
    if (!campaign) throw new Error("CAMPAIGN_NOT_FOUND");
    if (campaign.status !== "active") throw new Error("CAMPAIGN_NOT_ACTIVE");
    await tx.$queryRaw`SELECT id FROM "Campaign" WHERE id = ${campaign.id} FOR UPDATE`;
    const current = await tx.campaign.findUnique({ where: { id: campaign.id }, select: { status: true } });
    if (current?.status !== "active") throw new Error("CAMPAIGN_NOT_ACTIVE");
    return tx.campaignUpdate.create({ data: { id: randomUUID(), campaignId: campaign.id, authorId: actorId, ...parsed },
      select: { id: true, title: true, body: true, createdAt: true, campaignId: true } });
  });

  await appendFundraisingAuditLog({ actorId, action: "CAMPAIGN_UPDATE_PUBLISHED", entity: { type: "CAMPAIGN_UPDATE", id: update.id }, campaignId: update.campaignId,
    after: { title: update.title, createdAt: update.createdAt.toISOString() } });
  revalidateTag(FUNDRAISING_CAMPAIGNS_TAG, "max");
  await queueFundraisingCampaignUpdateNotification(update.id);
  return { id: update.id, title: update.title, createdAt: update.createdAt };
}