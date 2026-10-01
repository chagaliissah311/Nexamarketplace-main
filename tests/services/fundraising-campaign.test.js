import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findFundraisingCampaignCategory: vi.fn(),
  findFundraisingCampaignUser: vi.fn(),
  createFundraisingCampaign: vi.fn(),
  findFundraisingCampaignForOwner: vi.fn(),
  updateFundraisingCampaignIfStatus: vi.fn(),
  submitFundraisingCampaignForReview: vi.fn(),
  appendFundraisingAuditLog: vi.fn(),
}));

vi.mock("@/modules/fundraising/fundraising.repository.js", () => ({
  findFundraisingCampaignCategory: mocks.findFundraisingCampaignCategory,
  findFundraisingCampaignUser: mocks.findFundraisingCampaignUser,
  createFundraisingCampaign: mocks.createFundraisingCampaign,
  findFundraisingCampaignForOwner: mocks.findFundraisingCampaignForOwner,
  updateFundraisingCampaignIfStatus: mocks.updateFundraisingCampaignIfStatus,
  submitFundraisingCampaignForReview: mocks.submitFundraisingCampaignForReview,
}));
vi.mock("@/modules/fundraising/fundraising.service.js", () => ({ appendFundraisingAuditLog: mocks.appendFundraisingAuditLog }));
vi.mock("@/lib/prisma", () => ({ default: { donation: {}, auditLog: {} } }));
vi.mock("@/lib/pesapal", () => ({ getPesapalConfig: vi.fn(), normalizePesapalBillingAddress: vi.fn(), submitPesapalOrder: vi.fn() }));
vi.mock("@/lib/mpesaStkPush", async (importOriginal) => ({ ...await importOriginal(), initiateMpesaStkPush: vi.fn() }));

import { createFundraisingCampaign, submitFundraisingCampaignForReview, updateFundraisingCampaign } from "@/modules/fundraising";

const createInput = {
  title: "Help our community clinic",
  story: "Our local clinic needs essential equipment to continue providing reliable care to families in the surrounding villages.",
  goalAmountCents: 250_000_00,
  deadline: "2030-01-01T00:00:00.000Z",
  categoryId: "category-health",
  coverImageUrl: "https://ik.imagekit.io/nexa/clinic.jpg",
};

const campaign = (overrides = {}) => ({
  id: "campaign-1",
  ownerId: "owner-1",
  beneficiaryId: "owner-1",
  categoryId: "category-health",
  title: createInput.title,
  slug: "help-our-community-clinic-test",
  summary: createInput.story.slice(0, 280),
  story: createInput.story,
  goalAmountCents: BigInt(createInput.goalAmountCents),
  coverImageUrl: createInput.coverImageUrl,
  status: "draft",
  expiresAt: new Date(createInput.deadline),
  ...overrides,
});

describe("fundraising campaign lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findFundraisingCampaignCategory.mockResolvedValue({ id: "category-health", isActive: true });
    mocks.findFundraisingCampaignUser.mockResolvedValue({ id: "beneficiary-1" });
    mocks.appendFundraisingAuditLog.mockResolvedValue({ id: "audit-1" });
    mocks.createFundraisingCampaign.mockResolvedValue(campaign());
  });

  it("creates a draft with the owner as default beneficiary and writes an audit record", async () => {
    const result = await createFundraisingCampaign("owner-1", createInput);

    expect(mocks.createFundraisingCampaign).toHaveBeenCalledWith(expect.objectContaining({
      ownerId: "owner-1",
      beneficiaryId: "owner-1",
      goalAmountCents: BigInt(createInput.goalAmountCents),
      status: "draft",
    }));
    expect(mocks.appendFundraisingAuditLog).toHaveBeenCalledWith(expect.objectContaining({
      actorId: "owner-1",
      action: "CAMPAIGN_CREATED",
      entity: { type: "CAMPAIGN", id: "campaign-1" },
    }));
    expect(result).toMatchObject({ id: "campaign-1", status: "draft", goalAmountCents: String(createInput.goalAmountCents) });
  });

  it("allows an existing User to be the beneficiary", async () => {
    mocks.createFundraisingCampaign.mockResolvedValue(campaign({ beneficiaryId: "beneficiary-1" }));

    await createFundraisingCampaign("owner-1", { ...createInput, beneficiaryUserId: "beneficiary-1" });

    expect(mocks.findFundraisingCampaignUser).toHaveBeenCalledWith("beneficiary-1");
    expect(mocks.createFundraisingCampaign).toHaveBeenCalledWith(expect.objectContaining({ beneficiaryId: "beneficiary-1" }));
  });

  it("rejects campaign cover images hosted outside the configured trusted image hosts", async () => {
    await expect(createFundraisingCampaign("owner-1", { ...createInput, coverImageUrl: "https://tracking.example/cover.jpg" })).rejects.toThrow();
    expect(mocks.createFundraisingCampaign).not.toHaveBeenCalled();
  });

  it("rejects a non-owner edit", async () => {
    mocks.findFundraisingCampaignForOwner.mockResolvedValue(null);

    await expect(updateFundraisingCampaign("intruder", "campaign-1", { title: "Changed title" })).rejects.toThrow("CAMPAIGN_NOT_FOUND");
    expect(mocks.updateFundraisingCampaignIfStatus).not.toHaveBeenCalled();
  });

  it("returns an edited pending-review campaign to draft and audits before/after", async () => {
    mocks.findFundraisingCampaignForOwner.mockResolvedValue(campaign({ status: "pending_review" }));
    mocks.updateFundraisingCampaignIfStatus.mockResolvedValue(campaign({ title: "Updated clinic fundraiser", status: "draft" }));

    const result = await updateFundraisingCampaign("owner-1", "campaign-1", { title: "Updated clinic fundraiser" });

    expect(mocks.updateFundraisingCampaignIfStatus).toHaveBeenCalledWith("campaign-1", "owner-1", "pending_review", expect.objectContaining({
      title: "Updated clinic fundraiser",
      status: "draft",
      publishedAt: null,
    }));
    expect(mocks.appendFundraisingAuditLog).toHaveBeenCalledWith(expect.objectContaining({
      action: "CAMPAIGN_UPDATED",
      before: expect.objectContaining({ status: "pending_review" }),
      after: expect.objectContaining({ status: "draft" }),
    }));
    expect(result.status).toBe("draft");
  });

  it("does not allow an owner to edit an active campaign", async () => {
    mocks.findFundraisingCampaignForOwner.mockResolvedValue(campaign({ status: "active" }));

    await expect(updateFundraisingCampaign("owner-1", "campaign-1", { title: "Change" })).rejects.toThrow();
    expect(mocks.updateFundraisingCampaignIfStatus).not.toHaveBeenCalled();
  });

  it("submits a draft for review and audits the status transition", async () => {
    mocks.findFundraisingCampaignForOwner.mockResolvedValue(campaign());
    mocks.submitFundraisingCampaignForReview.mockResolvedValue(campaign({ status: "pending_review" }));

    const result = await submitFundraisingCampaignForReview("owner-1", "campaign-1");

    expect(mocks.submitFundraisingCampaignForReview).toHaveBeenCalledWith("campaign-1", "owner-1");
    expect(mocks.appendFundraisingAuditLog).toHaveBeenCalledWith(expect.objectContaining({
      action: "CAMPAIGN_SUBMITTED_FOR_REVIEW",
      before: expect.objectContaining({ status: "draft" }),
      after: expect.objectContaining({ status: "pending_review" }),
    }));
    expect(result.status).toBe("pending_review");
  });

  it("rejects submitting a pending-review campaign again", async () => {
    mocks.findFundraisingCampaignForOwner.mockResolvedValue(campaign({ status: "pending_review" }));

    await expect(submitFundraisingCampaignForReview("owner-1", "campaign-1")).rejects.toThrow("INVALID_CAMPAIGN_STATUS_TRANSITION");
    expect(mocks.submitFundraisingCampaignForReview).not.toHaveBeenCalled();
  });

  it("rejects unsafe fractional campaign goals and past deadlines", async () => {
    await expect(createFundraisingCampaign("owner-1", { ...createInput, goalAmountCents: 100.5 })).rejects.toThrow();
    await expect(createFundraisingCampaign("owner-1", { ...createInput, deadline: "2020-01-01T00:00:00.000Z" })).rejects.toThrow("CAMPAIGN_DEADLINE_MUST_BE_FUTURE");
    expect(mocks.createFundraisingCampaign).not.toHaveBeenCalled();
  });
});