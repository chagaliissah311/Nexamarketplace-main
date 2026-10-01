// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ access: vi.fn(), request: vi.fn(), review: vi.fn(), execute: vi.fn(), report: vi.fn(), reconcile: vi.fn(), requireRole: vi.fn(), moderate: vi.fn(), invalidate: vi.fn() }));
vi.mock("@/modules/fundraising", () => ({
  fundraisingAccess: mocks.access,
  fundraisingJson: (body, status = 200) => Response.json(JSON.parse(JSON.stringify(body, (_, value) => typeof value === "bigint" ? value.toString() : value)), { status }),
  fundraisingError: () => Response.json({ error: "Invalid request" }, { status: 400 }),
  financeRoles: ["super_admin", "finance"],
  requireFundraisingAdminRole: mocks.requireRole,
  getFundraisingModerationQueue: vi.fn(),
  moderateFundraisingCampaign: mocks.moderate,
  requestCreatorPayout: mocks.request, reviewCreatorPayout: mocks.review, executeCreatorPayout: mocks.execute,
  listFinanceQueue: vi.fn(), reportFundraisingCampaign: mocks.report, reconcileFundraisingTransfer: mocks.reconcile,
}));
vi.mock("@/lib/fundraisingRevalidation", () => ({ invalidateFundraisingCampaign: mocks.invalidate }));
import { POST as payoutRequest } from "../../app/api/fundraising/campaigns/[slug]/payouts/route.js";
import { PATCH as approvePayout, POST as sendPayout } from "../../app/api/admin/fundraising/payouts/route.js";
import { POST as report } from "../../app/api/fundraising/campaigns/[slug]/reports/route.js";
import { POST as reconcile } from "../../app/api/admin/fundraising/transfers/reconcile/route.js";
import { PATCH as moderateCampaign } from "../../app/api/admin/fundraising/campaigns/route.js";
describe("Phase 6 transport authorization", () => {
  beforeEach(() => vi.resetAllMocks());
  it.each([payoutRequest, approvePayout, sendPayout, report, reconcile])("does not mutate after access is denied", async (handler) => {
    mocks.access.mockResolvedValue({ response: Response.json({ error: "Forbidden" }, { status: 403 }) });
    expect((await handler(new Request("https://example.test/api", { method: "POST" }), { params: Promise.resolve({ slug: "cause" }) })).status).toBe(403);
    for (const fn of [mocks.request, mocks.review, mocks.execute, mocks.report, mocks.reconcile]) expect(fn).not.toHaveBeenCalled();
  });
  it("uses the authenticated owner for payout requests", async () => {
    mocks.access.mockResolvedValue({ userId: "actual-owner" });
    mocks.request.mockResolvedValue({ id: "request" });
    const input = { requestedAmountCents: 10000 };
    await payoutRequest(new Request("https://example.test/api", { method: "POST", body: JSON.stringify(input) }), { params: Promise.resolve({ slug: "cause" }) });
    expect(mocks.request).toHaveBeenCalledWith("actual-owner", "cause", input);
  });
  it("restricts transfer execution to finance roles", async () => {
    mocks.access.mockResolvedValue({ userId: "finance" });
    mocks.execute.mockResolvedValue({ status: "processing" });
    const request = new Request("https://example.test/api", { method: "POST", body: JSON.stringify({ transferId: "290f8d25-bc49-4e1e-bb38-f707898ee252" }) });
    await sendPayout(request);
    expect(mocks.access).toHaveBeenCalledWith(request, ["super_admin", "finance"], "payouts");
  });

  it("serializes moderation responses without leaking raw BigInt values", async () => {
    mocks.requireRole.mockResolvedValue({ authorized: true, userId: "moderator-1" });
    mocks.moderate.mockResolvedValue({ id: "campaign-1", slug: "clinic", goalAmountCents: 250000n, status: "active" });
    const request = new Request("https://example.test/api/admin/fundraising/campaigns", {
      method: "PATCH",
      body: JSON.stringify({ campaignId: "campaign-1", decision: "approve", note: "Looks good and funded." }),
    });

    const response = await moderateCampaign(request);
    await expect(response.json()).resolves.toMatchObject({ campaign: { id: "campaign-1", goalAmountCents: "250000" } });
    expect(mocks.invalidate).toHaveBeenCalledWith("campaign-1", "clinic");
  });
});
