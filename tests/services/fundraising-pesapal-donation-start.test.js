import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findDonationByIdempotencyKey: vi.fn(),
  createDonationOrGetExisting: vi.fn(),
  findCampaignStatus: vi.fn(),
  findDonationStatus: vi.fn(),
  updateDonationStatusIfCurrent: vi.fn(),
  saveDonationPesapalMerchantReference: vi.fn(),
  saveDonationPesapalCheckout: vi.fn(),
  getPesapalConfig: vi.fn(),
  normalizePesapalBillingAddress: vi.fn(),
  submitPesapalOrder: vi.fn(),
}));

vi.mock("@/modules/fundraising/donation.repository.js", () => ({
  findDonationByIdempotencyKey: mocks.findDonationByIdempotencyKey,
  createDonationOrGetExisting: mocks.createDonationOrGetExisting,
  findCampaignStatus: mocks.findCampaignStatus,
  findDonationStatus: mocks.findDonationStatus,
  updateDonationStatusIfCurrent: mocks.updateDonationStatusIfCurrent,
  saveDonationPesapalMerchantReference: mocks.saveDonationPesapalMerchantReference,
  saveDonationPesapalCheckout: mocks.saveDonationPesapalCheckout,
}));
vi.mock("@/lib/pesapal", () => ({
  getPesapalConfig: mocks.getPesapalConfig,
  normalizePesapalBillingAddress: mocks.normalizePesapalBillingAddress,
  submitPesapalOrder: mocks.submitPesapalOrder,
}));
vi.mock("@/lib/mpesaStkPush", async (importOriginal) => ({ ...await importOriginal(), initiateMpesaStkPush: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ default: { auditLog: { create: vi.fn() } } }));

import { startPesapalDonation } from "@/modules/fundraising";

const input = {
  donorId: "user-1",
  campaignId: "campaign-1",
  amountCents: 15_000,
  phone: "0712345678",
  donorEmail: "donor@example.test",
  idempotencyKey: "pesapal-donation-key-12345",
};

function setupNewDonation() {
  mocks.findDonationByIdempotencyKey.mockResolvedValue(null);
  mocks.findCampaignStatus.mockResolvedValue({ id: "campaign-1", status: "active" });
  mocks.createDonationOrGetExisting.mockResolvedValue({
    id: "donation-1", donorId: "user-1", campaignId: "campaign-1", amountCents: 15_000n,
    status: "initiated", paymentProvider: "pesapal", providerReference: null,
  });
  mocks.findDonationStatus.mockResolvedValue({ id: "donation-1", status: "initiated" });
  mocks.updateDonationStatusIfCurrent.mockResolvedValue({ id: "donation-1", status: "pending" });
  mocks.saveDonationPesapalMerchantReference.mockImplementation(async (_id, merchantReference) => ({
    id: "donation-1", status: "pending", providerMerchantReference: merchantReference,
  }));
  mocks.getPesapalConfig.mockReturnValue({ ipnId: "ipn-1" });
  mocks.normalizePesapalBillingAddress.mockReturnValue({ email_address: input.donorEmail, phone_number: "254712345678" });
  mocks.submitPesapalOrder.mockResolvedValue({ order_tracking_id: "track-1", redirect_url: "https://pesapal.example/hosted" });
  mocks.saveDonationPesapalCheckout.mockImplementation(async (_id, merchantReference, trackingId, checkoutUrl) => ({
    id: "donation-1", status: "pending", providerMerchantReference: merchantReference,
    providerReference: trackingId, providerCheckoutUrl: checkoutUrl,
  }));
}

describe("Pesapal hosted fundraising donation checkout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupNewDonation();
  });

  it("returns a hosted redirect and persists merchant reference, tracking ID, and URL", async () => {
    const result = await startPesapalDonation(input, "https://example.test");
    const [payload] = mocks.submitPesapalOrder.mock.calls[0];

    expect(payload).toMatchObject({
      currency: "KES",
      amount: 150,
      callback_url: "https://example.test/api/fundraising/donations/pesapal-callback?donationId=donation-1",
      notification_id: "ipn-1",
      billing_address: { email_address: "donor@example.test", phone_number: "254712345678" },
    });
    expect(Object.keys(payload)).not.toEqual(expect.arrayContaining(["cardNumber", "cvv"]));
    expect(mocks.saveDonationPesapalCheckout).toHaveBeenCalledWith("donation-1", expect.stringMatching(/^FUND-donation-1-/), "track-1", "https://pesapal.example/hosted");
    expect(result).toMatchObject({ trackingId: "track-1", redirectUrl: "https://pesapal.example/hosted", reused: false });
  });

  it("returns the existing hosted URL without creating another Pesapal order", async () => {
    const existing = {
      id: "donation-1", donorId: "user-1", campaignId: "campaign-1", amountCents: 15_000n,
      status: "pending", paymentProvider: "pesapal", providerReference: "track-1",
      providerMerchantReference: "merchant-1", providerCheckoutUrl: "https://pesapal.example/hosted",
    };
    mocks.findDonationByIdempotencyKey.mockResolvedValue(existing);

    await expect(startPesapalDonation(input, "https://example.test")).resolves.toMatchObject({
      donation: existing,
      trackingId: "track-1",
      redirectUrl: "https://pesapal.example/hosted",
      reused: true,
    });
    expect(mocks.submitPesapalOrder).not.toHaveBeenCalled();
  });

  it("does not reuse an M-Pesa donation's idempotency key for Pesapal", async () => {
    mocks.findDonationByIdempotencyKey.mockResolvedValue({
      id: "donation-1", donorId: "user-1", campaignId: "campaign-1", amountCents: 15_000n,
      status: "pending", paymentProvider: "mpesa",
    });

    await expect(startPesapalDonation(input, "https://example.test")).rejects.toThrow("IDEMPOTENCY_KEY_REUSED");
    expect(mocks.submitPesapalOrder).not.toHaveBeenCalled();
  });

  it("rejects card fields so payment details must stay on Pesapal's hosted page", async () => {
    await expect(startPesapalDonation({ ...input, cardNumber: "4111111111111111", cvv: "123" }, "https://example.test")).rejects.toThrow();
    expect(mocks.submitPesapalOrder).not.toHaveBeenCalled();
  });
});