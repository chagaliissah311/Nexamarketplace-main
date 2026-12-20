import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getOverview: vi.fn(),
  listPlans: vi.fn(),
  findReceipt: vi.fn(),
  findEmailReceipt: vi.fn(),
}));

vi.mock("@/modules/fundraising/donor.repository.js", () => ({
  getFundraisingDonorOverview: mocks.getOverview,
  listFundraisingRecurringPlansForDonor: mocks.listPlans,
  findFundraisingDonationReceipt: mocks.findReceipt,
  findConfirmedFundraisingDonationForReceipt: mocks.findEmailReceipt,
}));

import { getConfirmedDonationReceiptForEmail, getFundraisingDonorDashboard, getFundraisingDonationReceipt } from "../../modules/fundraising/donor.service.js";

describe("fundraising donor dashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getOverview.mockResolvedValue({ donations: [], lifetimeAmountCents: 0n });
    mocks.listPlans.mockResolvedValue([]);
  });

  it.each([
    [0n, "Supporter"],
    [499_999n, "Supporter"],
    [500_000n, "Champion"],
    [4_999_999n, "Champion"],
    [5_000_000n, "Patron"],
  ])("assigns the correct lifetime tier for %s cents", async (lifetimeAmountCents, tier) => {
    mocks.getOverview.mockResolvedValue({ donations: [], lifetimeAmountCents });
    await expect(getFundraisingDonorDashboard("donor-1")).resolves.toMatchObject({
      lifetimeAmountCents: lifetimeAmountCents.toString(),
      tier: { name: tier },
    });
  });

  it("maps confirmed donation records and monthly plans into safe dashboard data", async () => {
    mocks.getOverview.mockResolvedValue({
      lifetimeAmountCents: 250_000n,
      donations: [{
        id: "donation-1", amountCents: 100_000n, chargeAmountCents: 105_000n,
        paymentProvider: "mpesa", providerReceipt: "ABC123", confirmedAt: new Date("2026-09-01T10:00:00Z"),
        campaign: { slug: "clinic", title: "Community Clinic" },
      }],
    });
    mocks.listPlans.mockResolvedValue([{
      id: "plan-1", amountCents: 100_000n, status: "active", frequency: "monthly",
      nextChargeAt: new Date("2026-10-01T10:00:00Z"), failureCount: 0,
      createdAt: new Date("2026-09-01T10:00:00Z"), campaign: { slug: "clinic", title: "Community Clinic" },
    }]);

    const dashboard = await getFundraisingDonorDashboard("donor-1");

    expect(dashboard).toMatchObject({
      tier: { name: "Supporter" },
      donations: [{ id: "donation-1", amountCents: "100000", chargeAmountCents: "105000" }],
      recurringPlans: [{ id: "plan-1", amountCents: "100000", status: "active" }],
    });
    expect(dashboard.recurringPlans[0]).not.toHaveProperty("phoneEncrypted");
  });

  it("only returns a receipt lookup scoped to the donor", async () => {
    mocks.findReceipt.mockResolvedValue({
      id: "donation-1", amountCents: 100_000n, chargeAmountCents: 105_000n,
      platformFeeCents: 2_000n, providerFeeCents: 3_000n, beneficiaryAmountCents: 95_000n,
      currency: "KES", paymentProvider: "mpesa", providerReceipt: "ABC123", confirmedAt: new Date("2026-09-01T10:00:00Z"),
      receiptEmailedAt: null, isAnonymous: true, donor: { name: "Donor", email: "donor@example.test" },
      campaign: { title: "Community Clinic", slug: "clinic" },
    });

    const receipt = await getFundraisingDonationReceipt("donation-1", "donor-1");

    expect(mocks.findReceipt).toHaveBeenCalledWith("donation-1", "donor-1");
    expect(receipt).toMatchObject({ id: "donation-1", donorName: "Anonymous donor", amountCents: "100000" });
  });

  it("uses the donor-entered email when no linked donor email exists", async () => {
    mocks.findEmailReceipt.mockResolvedValue({
      id: "donation-2", amountCents: 10_000n, currency: "KES", isAnonymous: false,
      donorEmail: "guest-donor@example.test", donor: { name: "Guest Donor", email: null },
      campaign: { title: "Community Clinic", slug: "clinic" },
    });

    const receipt = await getConfirmedDonationReceiptForEmail("donation-2");

    expect(receipt.donorEmail).toBe("guest-donor@example.test");
  });
});