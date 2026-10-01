import { randomUUID } from "node:crypto";
import { z } from "zod";
import { appendFundraisingAuditLog } from "./fundraising.service.js";
import {
  createFundraisingCampaign as persistCampaign,
  findFundraisingCampaignCategory,
  findFundraisingCampaignForOwner,
  findFundraisingCampaignUser,
  submitFundraisingCampaignForReview as persistCampaignSubmission,
  updateFundraisingCampaignIfStatus,
} from "./fundraising.repository.js";
import { assertCampaignStatusTransition } from "./campaign-state.js";
import { canOptimizeFundraisingImage } from "@/lib/fundraisingImages";
import { verifyBeneficiaryPhoto } from "@/lib/fundraisingBeneficiaryPhoto";

const campaignFields = z.object({
  title: z.string().trim().min(5).max(120),
  story: z.string().trim().min(50).max(20_000),
  summary: z.string().trim().min(10).max(280).optional(),
  goalAmountCents: z.number().int().safe().positive(),
  deadline: z.iso.datetime({ offset: true }),
  categoryId: z.string().trim().min(1),
  coverImageUrl: z.union([
    z.string().url().refine((url) => canOptimizeFundraisingImage(url)),
    z.literal(""),
    z.null(),
  ]).optional(),
  beneficiaryUserId: z.string().trim().min(1).optional(),
  beneficiaryPhotoFileId: z.string().trim().max(128).nullable().optional(),
});

const createCampaignInput = campaignFields.strict();
const updateCampaignInput = campaignFields.partial().strict().refine((input) => Object.keys(input).length > 0, {
  message: "At least one campaign field must be updated",
});

function createSlug(title) {
  const base = title.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "campaign";
  return `${base}-${randomUUID().slice(0, 8)}`;
}

function auditSnapshot(campaign) {
  return {
    title: campaign.title,
    summary: campaign.summary,
    story: campaign.story,
    goalAmountCents: campaign.goalAmountCents.toString(),
    expiresAt: campaign.expiresAt.toISOString(),
    categoryId: campaign.categoryId,
    coverImageUrl: campaign.coverImageUrl,
    beneficiaryId: campaign.beneficiaryId,
    beneficiaryPhotoUrl: campaign.beneficiaryPhotoUrl || null,
    status: campaign.status,
  };
}

function actionResult(campaign) {
  return {
    id: campaign.id,
    slug: campaign.slug,
    title: campaign.title,
    status: campaign.status,
    goalAmountCents: campaign.goalAmountCents.toString(),
    expiresAt: campaign.expiresAt.toISOString(),
  };
}

async function validateReferences(input, ownerId) {
  const category = await findFundraisingCampaignCategory(input.categoryId);
  if (!category?.isActive) throw new Error("CAMPAIGN_CATEGORY_NOT_AVAILABLE");
  const beneficiaryId = input.beneficiaryUserId || ownerId;
  if (beneficiaryId !== ownerId && !await findFundraisingCampaignUser(beneficiaryId)) {
    throw new Error("CAMPAIGN_BENEFICIARY_NOT_FOUND");
  }
  return beneficiaryId;
}

function parseDeadline(deadline) {
  const date = new Date(deadline);
  if (!Number.isFinite(date.getTime()) || date <= new Date()) throw new Error("CAMPAIGN_DEADLINE_MUST_BE_FUTURE");
  return date;
}

export async function createFundraisingCampaign(ownerId, input) {
  const parsed = createCampaignInput.parse(input);
  const expiresAt = parseDeadline(parsed.deadline);
  const beneficiaryId = await validateReferences(parsed, ownerId);
  const beneficiaryPhotoUrl = parsed.beneficiaryPhotoFileId ? await verifyBeneficiaryPhoto(ownerId, parsed.beneficiaryPhotoFileId) : null;
  const campaign = await persistCampaign({
    ownerId,
    beneficiaryId,
    beneficiaryPhotoUrl,
    categoryId: parsed.categoryId,
    title: parsed.title,
    slug: createSlug(parsed.title),
    summary: parsed.summary || parsed.story.slice(0, 280),
    story: parsed.story,
    goalAmountCents: BigInt(parsed.goalAmountCents),
    coverImageUrl: parsed.coverImageUrl || null,
    expiresAt,
    status: "draft",
  });

  await appendFundraisingAuditLog({
    actorId: ownerId,
    action: "CAMPAIGN_CREATED",
    entity: { type: "CAMPAIGN", id: campaign.id },
    campaignId: campaign.id,
    after: auditSnapshot(campaign),
  });
  return actionResult(campaign);
}

export async function updateFundraisingCampaign(ownerId, campaignId, input) {
  const parsed = updateCampaignInput.parse(input);
  const campaign = await findFundraisingCampaignForOwner(campaignId, ownerId);
  if (!campaign) throw new Error("CAMPAIGN_NOT_FOUND");
  assertCampaignStatusTransition(campaign.status, campaign.status === "pending_review" ? "draft" : campaign.status);

  if (campaign.status !== "draft" && campaign.status !== "pending_review") {
    throw new Error("CAMPAIGN_NOT_EDITABLE");
  }
  const beneficiaryId = parsed.beneficiaryUserId === undefined ? campaign.beneficiaryId || ownerId : await validateReferences({ ...parsed, categoryId: parsed.categoryId || campaign.categoryId }, ownerId);
  if (parsed.categoryId !== undefined) await validateReferences({ ...parsed, categoryId: parsed.categoryId }, ownerId);

  const data = {
    ...(parsed.beneficiaryPhotoFileId !== undefined ? { beneficiaryPhotoUrl: parsed.beneficiaryPhotoFileId ? await verifyBeneficiaryPhoto(ownerId, parsed.beneficiaryPhotoFileId) : null } : {}),
    ...(parsed.title !== undefined ? { title: parsed.title, slug: createSlug(parsed.title) } : {}),
    ...(parsed.story !== undefined ? { story: parsed.story } : {}),
    ...(parsed.summary !== undefined ? { summary: parsed.summary } : parsed.story !== undefined ? { summary: parsed.story.slice(0, 280) } : {}),
    ...(parsed.goalAmountCents !== undefined ? { goalAmountCents: BigInt(parsed.goalAmountCents) } : {}),
    ...(parsed.deadline !== undefined ? { expiresAt: parseDeadline(parsed.deadline) } : {}),
    ...(parsed.categoryId !== undefined ? { categoryId: parsed.categoryId } : {}),
    ...(parsed.coverImageUrl !== undefined ? { coverImageUrl: parsed.coverImageUrl || null } : {}),
    ...(parsed.beneficiaryUserId !== undefined ? { beneficiaryId } : {}),
    moderationNote: null,
    ...(campaign.status === "pending_review" ? { status: "draft", publishedAt: null } : {}),
  };
  const updated = await updateFundraisingCampaignIfStatus(campaign.id, ownerId, campaign.status, data);
  if (!updated) throw new Error("CAMPAIGN_STATUS_CHANGED");

  await appendFundraisingAuditLog({
    actorId: ownerId,
    action: "CAMPAIGN_UPDATED",
    entity: { type: "CAMPAIGN", id: campaign.id },
    campaignId: campaign.id,
    before: auditSnapshot(campaign),
    after: auditSnapshot(updated),
  });
  return actionResult(updated);
}

export async function submitFundraisingCampaignForReview(ownerId, campaignId) {
  const campaign = await findFundraisingCampaignForOwner(campaignId, ownerId);
  if (!campaign) throw new Error("CAMPAIGN_NOT_FOUND");
  assertCampaignStatusTransition(campaign.status, "pending_review");
  const submitted = await persistCampaignSubmission(campaign.id, ownerId);
  if (!submitted) throw new Error("CAMPAIGN_STATUS_CHANGED");

  await appendFundraisingAuditLog({
    actorId: ownerId,
    action: "CAMPAIGN_SUBMITTED_FOR_REVIEW",
    entity: { type: "CAMPAIGN", id: campaign.id },
    campaignId: campaign.id,
    before: auditSnapshot(campaign),
    after: auditSnapshot(submitted),
  });
  return actionResult(submitted);
}
