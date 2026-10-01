import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findDonationByIdempotencyKey: vi.fn(),
  createDonationOrGetExisting: vi.fn(),
  findCampaignStatus: vi.fn(),
  findDonationStatus: vi.fn(),
  updateDonationStatusIfCurrent: vi.fn(),
  saveDonationProviderReference: vi.fn(),
  initiateMpesaStkPush: vi.fn(),
}));

vi.mock("@/modules/fundraising/donation.repository.js", () => ({
  findDonationByIdempotencyKey: mocks.findDonationByIdempotencyKey,
  createDonationOrGetExisting: mocks.createDonationOrGetExisting,
  findCampaignStatus: mocks.findCampaignStatus,
  findDonationStatus: mocks.findDonationStatus,
  updateDonationStatusIfCurrent: mocks.updateDonationStatusIfCurrent,
  saveDonationProviderReference: mocks.saveDonationProviderReference,
}));
vi.mock("@/lib/mpesaStkPush", async (importOriginal) => ({
  ...await importOriginal(),
  initiateMpesaStkPush: mocks.initiateMpesaStkPush,
}));
vi.mock("@/lib/prisma", () => ({ default: { auditLog: { create: vi.fn() } } }));

import { startMpesaDonation } from "@/modules/fundraising";
import { normalizeKenyanMpesaPhone } from "@/lib/mpesaStkPush";

const request = {
  donorId: "user-1",
  campaignId: "campaign-1",
  amountCents: 15_000,
  phone: "0712345678",
  idempotencyKey: "donation-attempt-123456",
};

function setupNewDonation() {
  mocks.findDonationByIdempotencyKey.mockResolvedValue(null);
  mocks.findCampaignStatus.mockResolvedValue({ id: request.campaignId, status: "active" });
  mocks.createDonationOrGetExisting.mockResolvedValue({
    id: "donation-1", donorId: request.donorId, campaignId: request.campaignId,
    amountCents: BigInt(request.amountCents), status: "initiated", paymentProvider: "mpesa", providerReference: null,
  });
  mocks.findDonationStatus.mockResolvedValue({ id: "donation-1", status: "initiated" });
  mocks.updateDonationStatusIfCurrent.mockResolvedValue({
    id: "donation-1", donorId: request.donorId, campaignId: request.campaignId,
    amountCents: BigInt(request.amountCents), status: "pending", paymentProvider: "mpesa", providerReference: null,
  });
  mocks.initiateMpesaStkPush.mockResolvedValue({ checkoutRequestId: "ws_CO_123" });
  mocks.saveDonationProviderReference.mockResolvedValue({ id: "donation-1", status: "pending", providerReference: "ws_CO_123" });
}

describe("fundraising M-Pesa donation start", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ["0712345678", "254712345678"],
    ["0112345678", "254112345678"],
    ["+254 712 345 678", "254712345678"],
    ["254112345678", "254112345678"],
  ])("normalizes Kenyan number %s", (input, expected) => {
    expect(normalizeKenyanMpesaPhone(input)).toBe(expected);
  });

  it("creates initiated, claims pending, and starts STK using KES and the normalized phone", async () => {
    setupNewDonation();

    const result = await startMpesaDonation(request, "https://example.test");

    expect(mocks.createDonationOrGetExisting).toHaveBeenCalledWith(expect.objectContaining({
      status: "initiated",
      paymentProvider: "mpesa",
      amountCents: 15_000n,
    }));
    expect(mocks.updateDonationStatusIfCurrent).toHaveBeenCalledWith("donation-1", "initiated", "pending", undefined);
    expect(mocks.initiateMpesaStkPush).toHaveBeenCalledWith(expect.objectContaining({
      amountKes: 150,
      phone: "254712345678",
      accountReference: "FUNDNATION-1",
      callbackUrl: "https://example.test/api/fundraising/donations/mpesa-callback",
    }));
    expect(result).toMatchObject({ checkoutRequestId: "ws_CO_123", donation: { status: "pending" }, reused: false });
  });

  it.each([0, 999, 1_000_000_100, 1_050])("rejects invalid amountCents %s before creating a donation", async (amountCents) => {
    await expect(startMpesaDonation({ ...request, amountCents }, "https://example.test")).rejects.toThrow();
    expect(mocks.createDonationOrGetExisting).not.toHaveBeenCalled();
  });

  it("reuses an existing pending donation without starting another STK push", async () => {
    const existing = {
      id: "donation-1", donorId: request.donorId, campaignId: request.campaignId,
      amountCents: BigInt(request.amountCents), status: "pending", paymentProvider: "mpesa", providerReference: "ws_CO_existing",
    };
    mocks.findDonationByIdempotencyKey.mockResolvedValue(existing);

    await expect(startMpesaDonation(request, "https://example.test")).resolves.toMatchObject({
      donation: existing,
      checkoutRequestId: "ws_CO_existing",
      reused: true,
    });
    expect(mocks.initiateMpesaStkPush).not.toHaveBeenCalled();
  });

  it("marks a definite provider rejection failed", async () => {
    setupNewDonation();
    mocks.initiateMpesaStkPush.mockRejectedValue(Object.assign(new Error("Rejected"), { paymentRejected: true }));
    mocks.findDonationStatus
      .mockResolvedValueOnce({ id: "donation-1", status: "initiated" })
      .mockResolvedValueOnce({ id: "donation-1", status: "pending" });
    mocks.updateDonationStatusIfCurrent
      .mockResolvedValueOnce({ id: "donation-1", status: "pending" })
      .mockResolvedValueOnce({ id: "donation-1", status: "failed" });

    await expect(startMpesaDonation(request, "https://example.test")).rejects.toThrow("Rejected");
    expect(mocks.updateDonationStatusIfCurrent).toHaveBeenNthCalledWith(2, "donation-1", "pending", "failed", undefined);
  });
});