'use server';

import { auth } from "@clerk/nextjs/server";
import { revalidateTag } from "next/cache";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import {
  createFundraisingCampaign,
  submitFundraisingCampaignForReview,
  updateFundraisingCampaign,
  FUNDRAISING_CAMPAIGNS_TAG,
  fundraisingCampaignTag,
} from "@/modules/fundraising";

function invalidateCampaignPages(slug?: string) {
  revalidateTag(FUNDRAISING_CAMPAIGNS_TAG, "max");
  if (slug) revalidateTag(fundraisingCampaignTag(slug), "max");
}

async function requireActorId() {
  const { userId } = await auth();
  if (!userId) throw new Error("UNAUTHORIZED");
  const limit = await checkRateLimit(`fundraising-actions:${userId}`, 30, 60_000);
  if (!limit.allowed) throw new Error("TOO_MANY_REQUESTS");
  return userId;
}

export async function createCampaignAction(input: unknown) {
  const actorId = await requireActorId();
  const campaign = await createFundraisingCampaign(actorId, input);
  const submitted = await submitFundraisingCampaignForReview(actorId, campaign.id);
  invalidateCampaignPages(submitted.slug);
  return submitted;
}

export async function updateCampaignAction(campaignId: string, input: unknown) {
  const actorId = await requireActorId();
  const campaign = await updateFundraisingCampaign(actorId, campaignId, input);
  invalidateCampaignPages(campaign.slug);
  return campaign;
}

export async function submitCampaignForReviewAction(campaignId: string) {
  const actorId = await requireActorId();
  const campaign = await submitFundraisingCampaignForReview(actorId, campaignId);
  invalidateCampaignPages(campaign.slug);
  return campaign;
}