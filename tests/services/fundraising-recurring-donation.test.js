import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findCampaignStatus: vi.fn(),
  createPlan: vi.fn(),
  findPlanForCharge: vi.fn(),
  attachDonation: vi.fn(),
  findPlanPending: vi.fn(),
  listDue: vi.fn(),
  listReminders: vi.fn(),
  markReminder: vi.fn(),
  resetReminder: vi.fn(),
  startMpesaDonation: vi.fn(),
  sendReminder: vi.fn(),
}));

vi.mock("@/lib/mpesaStkPush", async (importOriginal) => ({ ...await importOriginal() }));
vi.mock("@/lib/fundraisingEmail", () => ({ sendDonationReminderEmail: mocks.sendReminder }));
vi.mock("@/modules/fundraising/donation.repository.js", () => ({ findCampaignStatus: mocks.findCampaignStatus }));
vi.mock("@/modules/fundraising/donation.service.js", () => ({
  MIN_DONATION_AMOUNT_CENTS: 1_000,
  MAX_DONATION_AMOUNT_CENTS: 1_000_000_000,
  startMpesaDonation: mocks.startMpesaDonation,
}));
vi.mock("@/modules/fundraising/recurring-donation.repository.js", () => ({
  createFundraisingRecurringPlan: mocks.createPlan,
  findFundraisingRecurringPlanForCharge: mocks.findPlanForCharge,
  attachDonationToRecurringPlan: mocks.attachDonation,
  findRecurringPlanWithPendingDonation: mocks.findPlanPending,
  listRecurringPlansDue: mocks.listDue,
  listRecurringPlansNeedingReminder: mocks.listReminders,
  markRecurringPlanReminderSent: mocks.markReminder,
  resetRecurringPlanReminder: mocks.resetReminder,
}));

import {
  createMonthlyFundraisingDonation,
  processDueRecurringDonationPlans,
  sendRecurringDonationReminders,
  startRecurringDonationCycle,
} from "../../modules/fundraising/recurring-donation.service.js";
import { encryptRecurringPhone } from "../../modules/fundraising/recurring-donation-crypto.js";

const plan = {
  id: "plan-1", donorId: "donor-1", campaignId: "campaign-1", amountCents: 10_000n,
  phoneEncrypted: "encrypted-phone", coverFees: false, isAnonymous: false, showInLeaderboard: false,
  nextChargeAt: new Date("2026-09-29T10:00:00.000Z"), failureCount: 0, pendingDonationId: null,
};

describe("monthly fundraising donations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("FUNDRAISING_PHONE_ENCRYPTION_KEY", "test-encryption-key-for-recurring-plans");
    plan.phoneEncrypted = encryptRecurringPhone("254712345678");
    mocks.findCampaignStatus.mockResolvedValue({ id: "campaign-1", status: "active" });
    mocks.createPlan.mockResolvedValue({ id: "plan-1" });
    mocks.findPlanForCharge.mockResolvedValue(plan);
    mocks.attachDonation.mockResolvedValue({ count: 1 });
    mocks.startMpesaDonation.mockResolvedValue({ donation: { id: "donation-1", status: "pending" }, checkoutRequestId: "checkout-1" });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("stores an encrypted number and starts the first M-Pesa prompt with monthly consent details", async () => {
    const result = await createMonthlyFundraisingDonation("donor-1", {
      campaignId: "campaign-1", amountCents: 10_000, phone: "+254 712 345 678", isAnonymous: true,
    }, "https://example.test", new Date("2026-09-29T10:00:00.000Z"));
    const saved = mocks.createPlan.mock.calls[0][0];

    expect(saved).toMatchObject({ donorId: "donor-1", campaignId: "campaign-1", frequency: "monthly", status: "active", isAnonymous: true, showInLeaderboard: false });
    expect(saved.phoneEncrypted).not.toContain("254712345678");
    expect(mocks.startMpesaDonation).toHaveBeenCalledWith(expect.objectContaining({
      recurringDonationId: "plan-1", phone: "254712345678", idempotencyKey: "recurring-plan-1-20260929100000-0",
    }), "https://example.test");
    expect(result).toMatchObject({ recurringDonationId: "plan-1", donation: { id: "donation-1", status: "pending" } });
  });

  it("does not bypass M-Pesa approval with hosted card payments", async () => {
    await expect(startRecurringDonationCycle("plan-1", "donor-1", "https://example.test")).resolves.toMatchObject({ donation: { id: "donation-1" } });
    expect(mocks.startMpesaDonation).toHaveBeenCalledWith(expect.objectContaining({ recurringDonationId: "plan-1" }), "https://example.test");
  });

  it("processes each due plan with an STK prompt rather than silently charging", async () => {
    mocks.listDue.mockResolvedValue([plan]);
    const step = { run: (_name, callback) => callback() };

    const result = await processDueRecurringDonationPlans({ step, now: plan.nextChargeAt, origin: "https://example.test" });

    expect(mocks.listDue).toHaveBeenCalledWith(plan.nextChargeAt, 100);
    expect(result).toMatchObject({ processed: 1, results: [{ status: "pending" }] });
  });

  it("sends the before-charge reminder before marking it delivered", async () => {
    mocks.listReminders.mockResolvedValue([{
      ...plan, amountCents: 10_000n, donor: { email: "donor@example.test", name: "Amina" }, campaign: { title: "Clinic" },
    }]);
    mocks.markReminder.mockResolvedValue({ count: 1 });
    mocks.sendReminder.mockResolvedValue({ sent: true });
    const step = { run: (_name, callback) => callback() };

    const result = await sendRecurringDonationReminders({ step, now: plan.nextChargeAt, baseUrl: "https://example.test" });

    expect(mocks.listReminders).toHaveBeenCalledWith(plan.nextChargeAt, new Date(plan.nextChargeAt.getTime() + 86_400_000), 100);
    expect(mocks.sendReminder).toHaveBeenCalledWith(expect.objectContaining({ to: "donor@example.test", campaignTitle: "Clinic", amountCents: "10000" }));
    expect(result).toMatchObject({ remindersFound: 1, results: [{ sent: true }] });
  });
});