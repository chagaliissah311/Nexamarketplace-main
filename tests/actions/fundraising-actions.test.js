import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  submit: vi.fn(),
  revalidateTag: vi.fn(),
  checkRateLimit: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("next/cache", () => ({ revalidateTag: mocks.revalidateTag }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock("@/modules/fundraising", () => ({
  createFundraisingCampaign: mocks.create,
  updateFundraisingCampaign: mocks.update,
  submitFundraisingCampaignForReview: mocks.submit,
  FUNDRAISING_CAMPAIGNS_TAG: "fundraising-campaigns",
  fundraisingCampaignTag: (slug) => `fundraising:campaign:${slug}`,
}));

import { createCampaignAction, submitCampaignForReviewAction, updateCampaignAction } from "@/app/actions/fundraising";

describe("fundraising campaign server actions", () => {
  beforeEach(() => { vi.resetAllMocks(); mocks.checkRateLimit.mockResolvedValue({ allowed: true }); });

  it("uses the authenticated Clerk user for each mutation", async () => {
    mocks.auth.mockResolvedValue({ userId: "owner-1" });
    mocks.create.mockResolvedValue({ id: "campaign-1", slug: "campaign-1" });
    mocks.update.mockResolvedValue({ id: "campaign-1", slug: "campaign-1" });
    mocks.submit.mockResolvedValue({ id: "campaign-1", slug: "campaign-1" });

    await createCampaignAction({ title: "input" });
    await updateCampaignAction("campaign-1", { title: "input" });
    await submitCampaignForReviewAction("campaign-1");

    expect(mocks.create).toHaveBeenCalledWith("owner-1", { title: "input" });
    expect(mocks.submit).toHaveBeenNthCalledWith(1, "owner-1", "campaign-1");
    expect(mocks.update).toHaveBeenCalledWith("owner-1", "campaign-1", { title: "input" });
    expect(mocks.submit).toHaveBeenNthCalledWith(2, "owner-1", "campaign-1");
  });

  it("rejects unauthenticated mutations before calling the service", async () => {
    mocks.auth.mockResolvedValue({ userId: null });

    await expect(createCampaignAction({})).resolves.toMatchObject({ ok: false, error: expect.stringContaining("sign in") });
    await expect(updateCampaignAction("campaign-1", {})).rejects.toThrow("UNAUTHORIZED");
    await expect(submitCampaignForReviewAction("campaign-1")).rejects.toThrow("UNAUTHORIZED");
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.submit).not.toHaveBeenCalled();
  });

  it("returns a saved campaign when review submission fails so the browser can recover it", async () => {
    mocks.auth.mockResolvedValue({ userId: "owner-1" });
    const campaign = { id: "campaign-1", slug: "campaign-1", status: "draft" };
    mocks.create.mockResolvedValue(campaign);
    mocks.submit.mockRejectedValue(new Error("DATABASE_UNAVAILABLE"));
    await expect(createCampaignAction({})).resolves.toMatchObject({ ok: false, savedCampaign: campaign, error: expect.stringContaining("was saved") });
    expect(mocks.create).toHaveBeenCalledOnce();
  });

  it("does not report a completed submission as failed when cache invalidation fails", async () => {
    mocks.auth.mockResolvedValue({ userId: "owner-1" });
    mocks.create.mockResolvedValue({ id: "campaign-1" });
    const submitted = { id: "campaign-1", slug: "campaign-1", status: "pending_review" };
    mocks.submit.mockResolvedValue(submitted);
    mocks.revalidateTag.mockImplementation(() => { throw new Error("Cache unavailable"); });
    await expect(createCampaignAction({})).resolves.toEqual({ ok: true, campaign: submitted });
  });

  it("returns useful validation errors without exposing internal failures", async () => {
    mocks.auth.mockResolvedValue({ userId: "owner-1" });
    mocks.create.mockRejectedValueOnce(new Error("CAMPAIGN_CATEGORY_NOT_AVAILABLE"));
    await expect(createCampaignAction({})).resolves.toMatchObject({ ok: false, error: "Choose an available fundraising category." });
    mocks.create.mockRejectedValueOnce(new Error("private database details"));
    const result = await createCampaignAction({});
    expect(result.ok).toBe(false);
    expect(result.error).toContain("Manage campaigns");
    expect(result.error).not.toContain("private database details");
  });
});
