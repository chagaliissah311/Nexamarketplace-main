import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findPlan: vi.fn(), advancePlan: vi.fn() }));
vi.mock("@/modules/fundraising/recurring-donation.repository.js", () => ({
  findFundraisingRecurringPlanForResult: mocks.findPlan,
  advanceFundraisingRecurringPlan: mocks.advancePlan,
}));

import { updateRecurringDonationAfterAttempt } from "../../modules/fundraising/recurring-donation-lifecycle.service.js";

describe("monthly donation attempt lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.advancePlan.mockResolvedValue({ count: 1 });
  });

  it("advances a confirmed month-end plan to the end of the next month", async () => {
    mocks.findPlan.mockResolvedValue({ id: "plan-1", status: "active", pendingDonationId: "donation-1", failureCount: 1 });

    await updateRecurringDonationAfterAttempt("plan-1", "donation-1", "confirmed", new Date("2026-01-31T10:00:00.000Z"));

    expect(mocks.advancePlan).toHaveBeenCalledWith("plan-1", "donation-1", expect.objectContaining({
      nextChargeAt: new Date("2026-02-28T10:00:00.000Z"),
      failureCount: 0,
      pendingDonationId: null,
      status: "active",
    }));
  });

  it("retries a failed STK prompt the next day and pauses after the third failure", async () => {
    mocks.findPlan.mockResolvedValue({ id: "plan-1", status: "active", pendingDonationId: "donation-1", failureCount: 2 });
    const now = new Date("2026-09-29T10:00:00.000Z");

    await updateRecurringDonationAfterAttempt("plan-1", "donation-1", "failed", now);

    expect(mocks.advancePlan).toHaveBeenCalledWith("plan-1", "donation-1", expect.objectContaining({
      status: "paused",
      nextChargeAt: new Date("2026-09-30T10:00:00.000Z"),
      failureCount: 3,
      pendingDonationId: null,
    }));
  });

  it("ignores status changes that do not match the pending donation", async () => {
    mocks.findPlan.mockResolvedValue({ id: "plan-1", status: "active", pendingDonationId: "other-donation", failureCount: 0 });
    await expect(updateRecurringDonationAfterAttempt("plan-1", "donation-1", "failed")).resolves.toBe(false);
    expect(mocks.advancePlan).not.toHaveBeenCalled();
  });
});