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
  let savedCampaign;
  try {
    const actorId = await requireActorId();
    savedCampaign = await createFundraisingCampaign(actorId, input);
    const submitted = await submitFundraisingCampaignForReview(actorId, savedCampaign.id);
    // A cache failure must not make a completed submission look unsuccessful.
    try { invalidateCampaignPages(submitted.slug); } catch {}
    return { ok: true as const, campaign: submitted };
  } catch (error) {
    const messages: Record<string, string> = {
      UNAUTHORIZED: "Please sign in again before submitting your fundraiser.",
      TOO_MANY_REQUESTS: "Too many attempts. Wait a minute before trying again.",
      CAMPAIGN_CATEGORY_NOT_AVAILABLE: "Choose an available fundraising category.",
      CAMPAIGN_BENEFICIARY_NOT_FOUND: "The beneficiary account could not be found. Check the account ID or leave it blank to use your own account.",
      CAMPAIGN_DEADLINE_MUST_BE_FUTURE: "Choose a fundraising deadline in the future.",
      INVALID_BENEFICIARY_PHOTO: "Please upload the beneficiary photo again before submitting.",
      INVALID_BENEFICIARY_PHOTO_URL: "Please upload the beneficiary photo again before submitting.",
    };
    const failure = error as { message?: string; name?: string };
    const message = savedCampaign
      ? "Your campaign was saved, but submission for review could not finish. Open Manage campaigns to continue with the saved campaign."
      : messages[failure?.message || ""] || (failure?.name === "ZodError"
        ? "Check your campaign details, goal, deadline and image before submitting."
        : "We could not confirm your submission. Check Manage campaigns before trying again; your entered details are still available here.");
    return { ok: false as const, error: message, savedCampaign };
  }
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
