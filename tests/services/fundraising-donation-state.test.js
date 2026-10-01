import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findDonationStatus: vi.fn(), updateDonationStatusIfCurrent: vi.fn() }));
vi.mock("@/modules/fundraising/donation.repository.js", () => mocks);

import { canTransitionDonationStatus, transitionDonationStatus } from "@/modules/fundraising";

const statuses = ["initiated", "pending", "confirmed", "failed", "refunded"];
const validTransitions = new Set([
  "initiated:pending",
  "pending:confirmed",
  "pending:failed",
  "confirmed:refunded",
]);
const statusPairs = statuses.flatMap((current) => statuses.map((next) => [current, next]));

describe("donation status state machine", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each(statusPairs)("checks transition %s -> %s", (current, next) => {
    expect(canTransitionDonationStatus(current, next)).toBe(validTransitions.has(`${current}:${next}`));
  });

  it("persists a valid transition with the previously read status", async () => {
    mocks.findDonationStatus.mockResolvedValue({ id: "donation-1", status: "pending" });
    const updatedDonation = { id: "donation-1", status: "confirmed" };
    mocks.updateDonationStatusIfCurrent.mockResolvedValue(updatedDonation);

    await expect(transitionDonationStatus({ donationId: "donation-1", nextStatus: "confirmed" })).resolves.toBe(updatedDonation);
    expect(mocks.updateDonationStatusIfCurrent).toHaveBeenCalledWith("donation-1", "pending", "confirmed", undefined);
  });

  it("rejects an invalid transition without writing", async () => {
    mocks.findDonationStatus.mockResolvedValue({ id: "donation-1", status: "initiated" });

    await expect(transitionDonationStatus({ donationId: "donation-1", nextStatus: "refunded" })).rejects.toThrow("INVALID_DONATION_STATUS_TRANSITION");
    expect(mocks.updateDonationStatusIfCurrent).not.toHaveBeenCalled();
  });

  it("rejects a write if the status changed concurrently", async () => {
    mocks.findDonationStatus.mockResolvedValue({ id: "donation-1", status: "pending" });
    mocks.updateDonationStatusIfCurrent.mockResolvedValue(null);

    await expect(transitionDonationStatus({ donationId: "donation-1", nextStatus: "failed" })).rejects.toThrow("DONATION_STATUS_CHANGED");
  });
});