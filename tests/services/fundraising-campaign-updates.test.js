import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ campaign: {}, campaignUpdate: {}, $queryRaw: vi.fn(), $transaction: vi.fn() }));
const audit = vi.hoisted(() => ({ append: vi.fn() }));
const events = vi.hoisted(() => ({ queue: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ default: db }));
vi.mock("next/cache", () => ({ unstable_cache: (fn) => fn, revalidateTag: vi.fn() }));
vi.mock("@/modules/fundraising/fundraising.service.js", () => ({ appendFundraisingAuditLog: audit.append }));
vi.mock("@/modules/fundraising/donation-events.service.js", () => ({ queueFundraisingCampaignUpdateNotification: events.queue }));

import { createFundraisingCampaignUpdate, listPublicFundraisingCampaignUpdates } from "@/modules/fundraising";

describe("fundraising campaign updates", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    db.$transaction.mockImplementation((fn) => fn(db));
    db.campaign.findFirst = vi.fn().mockResolvedValue({ id: "campaign-1", status: "active" });
    db.campaign.findUnique = vi.fn().mockResolvedValue({ status: "active" });
    db.campaignUpdate.create = vi.fn(async ({ data }) => ({ ...data, createdAt: new Date("2026-10-01T00:00:00.000Z") }));
    db.campaignUpdate.findMany = vi.fn();
    db.campaign.findFirst = vi.fn().mockResolvedValue({ id: "campaign-1", status: "active" });
    audit.append.mockResolvedValue({});
    events.queue.mockResolvedValue({ ids: ["queued"] });
  });

  it("publishes only for the owner, audits it, and queues a stable notification event", async () => {
    await expect(createFundraisingCampaignUpdate("owner-1", "school-fund", { title: "Roof complete", body: "The classroom roof is now complete." }))
      .resolves.toMatchObject({ id: expect.any(String), title: "Roof complete" });
    expect(db.campaign.findFirst).toHaveBeenCalledWith({ where: { slug: "school-fund", ownerId: "owner-1" }, select: { id: true, status: true } });
    expect(audit.append).toHaveBeenCalledWith(expect.objectContaining({ action: "CAMPAIGN_UPDATE_PUBLISHED" }));
    expect(events.queue).toHaveBeenCalledWith(expect.any(String));

    db.campaign.findFirst.mockResolvedValueOnce(null);
    await expect(createFundraisingCampaignUpdate("other-user", "school-fund", { title: "Another update", body: "This should not be published." })).rejects.toThrow("CAMPAIGN_NOT_FOUND");
  });

  it("does not expose updates for inactive or missing campaigns", async () => {
    db.campaign.findFirst.mockResolvedValueOnce(null);
    await expect(listPublicFundraisingCampaignUpdates("draft-campaign")).resolves.toBeNull();
    expect(db.campaignUpdate.findMany).not.toHaveBeenCalled();
  });
});