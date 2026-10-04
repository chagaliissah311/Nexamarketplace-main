import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listQueue: vi.fn(),
  moderate: vi.fn(),
  appendAudit: vi.fn(),
}));

vi.mock("@/modules/fundraising/fundraising.repository.js", () => ({
  listFundraisingCampaignModerationQueue: mocks.listQueue,
  moderateFundraisingCampaignIfPending: mocks.moderate,
}));
vi.mock("@/modules/fundraising/fundraising.service.js", () => ({ appendFundraisingAuditLog: mocks.appendAudit }));

import { getFundraisingModerationQueue, moderateFundraisingCampaign } from "../../modules/fundraising/fundraising-admin.service.js";

describe("fundraising campaign moderation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listQueue.mockResolvedValue([{ id: "campaign-1", status: "pending_review" }]);
    mocks.moderate.mockResolvedValue({ id: "campaign-1", slug: "clinic", title: "Clinic", status: "draft", moderationNote: "Add beneficiary proof" });
    mocks.appendAudit.mockResolvedValue({ id: "audit-1" });
  });

  it("lists only pending review campaigns", async () => {
    await expect(getFundraisingModerationQueue()).resolves.toEqual([{ id: "campaign-1", status: "pending_review" }]);
    expect(mocks.listQueue).toHaveBeenCalledWith("pending_review");
  });

  it.each([
    ["approve", "active"],
    ["reject", "rejected"],
    ["request_changes", "draft"],
  ])("records the %s decision as %s with an audit", async (decision, status) => {
    const note = decision === "approve" ? "" : "Please provide clearer beneficiary documentation.";
    await moderateFundraisingCampaign("moderator-1", { campaignId: "campaign-1", decision, note });
    expect(mocks.moderate).toHaveBeenCalledWith("campaign-1", expect.objectContaining({ status, moderationNote: note || null }));
    expect(mocks.appendAudit).toHaveBeenCalledWith(expect.objectContaining({
      actorId: "moderator-1",
      action: `CAMPAIGN_${decision.toUpperCase()}`,
      before: { status: "pending_review" },
      after: { status, note: note || null },
    }));
  });

  it("requires a note for rejection and requested changes", async () => {
    await expect(moderateFundraisingCampaign("moderator-1", { campaignId: "campaign-1", decision: "reject" })).rejects.toThrow();
    await expect(moderateFundraisingCampaign("moderator-1", { campaignId: "campaign-1", decision: "request_changes" })).rejects.toThrow();
    expect(mocks.moderate).not.toHaveBeenCalled();
  });
});