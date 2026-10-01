import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ default: { auditLog: { create: mocks.create } } }));

import { appendFundraisingAuditLog } from "@/modules/fundraising";

describe("fundraising audit log", () => {
  beforeEach(() => vi.clearAllMocks());

  it("appends actor, action, entity, before/after, IP, and server timestamp", async () => {
    mocks.create.mockImplementation(async ({ data }) => data);

    const result = await appendFundraisingAuditLog({
      actorId: "user-1",
      action: "CAMPAIGN_UPDATED",
      entity: { type: "CAMPAIGN", id: "campaign-1" },
      campaignId: "campaign-1",
      before: { status: "draft" },
      after: { status: "active" },
      ipAddress: "203.0.113.10",
    });

    expect(mocks.create).toHaveBeenCalledOnce();
    expect(result).toMatchObject({
      userId: "user-1",
      campaignId: "campaign-1",
      entityType: "FUNDRAISING_CAMPAIGN",
      entityId: "campaign-1",
      action: "CAMPAIGN_UPDATED",
      details: {
        before: { status: "draft" },
        after: { status: "active" },
        ipAddress: "203.0.113.10",
      },
    });
    expect(result.createdAt).toBeInstanceOf(Date);
    expect(mocks.create.mock.calls[0][0].data).not.toHaveProperty("updatedAt");
  });

  it("rejects invalid input before writing", async () => {
    await expect(appendFundraisingAuditLog({ actorId: "", action: "", entity: { type: "CAMPAIGN", id: "" } })).rejects.toThrow();
    expect(mocks.create).not.toHaveBeenCalled();
  });
});