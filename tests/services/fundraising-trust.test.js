// @vitest-environment node
import { describe, expect, it, vi, beforeEach } from "vitest";
const db = vi.hoisted(() => ({ donation: {}, $queryRaw: vi.fn(), $transaction: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ default: db }));
import { scoreCampaignRisk, reportFundraisingCampaign } from "../../modules/fundraising/trust.service.js";
import { createDonationOrGetExisting } from "../../modules/fundraising/donation.repository.js";
describe("fundraising trust rules", () => {
  beforeEach(() => { vi.resetAllMocks(); db.$transaction.mockImplementation((fn) => fn(db)); });
  it("flags duplicate campaigns, but popularity alone is insufficient", () => {
    expect(scoreCampaignRisk({ duplicateIds: ["copy"] })).toMatchObject({ score: 40, flagged: true });
    expect(scoreCampaignRisk({ attempts: 100 })).toMatchObject({ score: 20, flagged: false });
    expect(scoreCampaignRisk({ attempts: 10, maxDonorAttempts: 5 })).toMatchObject({ score: 25, flagged: false });
    expect(scoreCampaignRisk({ reports: 3, attempts: 30, failures: 20, duplicateIds: ["copy"] }).score).toBe(100);
  });
  it("rejects empty reports before database access", () => {
    expect(() => reportFundraisingCampaign("donor", "cause", { reason: "other", details: "" })).toThrow();
    expect(db.$transaction).not.toHaveBeenCalled();
  });
  it("blocks an eleventh cross-provider donation in the same window", async () => {
    db.donation.findUnique = vi.fn().mockResolvedValue(null);
    db.donation.count = vi.fn().mockResolvedValue(10);
    db.donation.create = vi.fn();
    await expect(createDonationOrGetExisting({ donorId: "donor", idempotencyKey: "new" })).rejects.toThrow("DONATION_VELOCITY_LIMIT");
    expect(db.$queryRaw).toHaveBeenCalled();
    expect(db.donation.create).not.toHaveBeenCalled();
  });
  it("allows idempotent replays without using velocity quota", async () => {
    const existing = { id: "existing" };
    db.donation.findUnique = vi.fn().mockResolvedValue(existing);
    db.donation.count = vi.fn();
    await expect(createDonationOrGetExisting({ donorId: "donor", idempotencyKey: "same" })).resolves.toEqual(existing);
    expect(db.donation.count).not.toHaveBeenCalled();
  });
});
