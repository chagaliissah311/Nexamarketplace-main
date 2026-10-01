import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  donationFindMany: vi.fn(),
  sentryCaptureException: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ default: { donation: { findMany: mocks.donationFindMany } } }));
vi.mock("@/lib/sentry", () => ({ captureException: mocks.sentryCaptureException }));

import { runStaleMpesaDonationReconciliation } from "@/modules/fundraising";

describe("scheduled M-Pesa donation reconciliation runner", () => {
  beforeEach(() => vi.clearAllMocks());

  it("queries M-Pesa donations older than five minutes", async () => {
    const now = new Date("2026-09-29T12:10:00.000Z");
    mocks.donationFindMany.mockResolvedValue([]);
    const step = { run: vi.fn((_name, callback) => callback()) };

    const result = await runStaleMpesaDonationReconciliation({ step, now });

    expect(mocks.donationFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ updatedAt: { lte: new Date("2026-09-29T12:05:00.000Z") } }),
      take: 100,
    }));
    expect(result).toEqual({ scannedCount: 0, confirmedCount: 0, failedCount: 0, pendingCount: 0 });
    expect(mocks.sentryCaptureException).not.toHaveBeenCalled();
  });

  it("captures scan failures in Sentry and rethrows them for Inngest retries", async () => {
    const failure = new Error("Stale donation scan failed");
    mocks.donationFindMany.mockRejectedValue(failure);
    const step = { run: vi.fn((_name, callback) => callback()) };

    await expect(runStaleMpesaDonationReconciliation({ step, now: new Date("2026-09-29T12:10:00.000Z") })).rejects.toBe(failure);

    expect(mocks.sentryCaptureException).toHaveBeenCalledWith(failure, {
      job: "reconcile-stale-fundraising-donations",
      donationId: undefined,
    });
  });

  it("scans both M-Pesa and Pesapal donations for stale reconciliation", async () => {
    const now = new Date("2026-09-29T12:10:00.000Z");
    mocks.donationFindMany.mockResolvedValue([]);
    const step = { run: vi.fn((_name, callback) => callback()) };

    await runStaleMpesaDonationReconciliation({ step, now });

    expect(mocks.donationFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ paymentProvider: "mpesa", status: "pending" }),
      take: 100,
    }));
    expect(mocks.donationFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ paymentProvider: "pesapal", status: "pending" }),
      take: 100,
    }));
  });
});