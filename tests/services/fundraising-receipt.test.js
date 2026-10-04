import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getReceipt: vi.fn(), markEmailed: vi.fn() }));
vi.mock("@/modules/fundraising/donor.repository.js", () => ({ markFundraisingDonationReceiptEmailed: mocks.markEmailed }));
vi.mock("@/modules/fundraising/donor.service.js", () => ({ getConfirmedDonationReceiptForEmail: mocks.getReceipt }));

import { emailFundraisingDonationReceipt, generateFundraisingDonationReceiptPdf } from "../../modules/fundraising/donation-receipt.service.js";

const receipt = {
  id: "donation-1", amountCents: "100000", chargeAmountCents: "105000", platformFeeCents: "2000", providerFeeCents: "3000",
  beneficiaryAmountCents: "95000", currency: "KES", paymentProvider: "mpesa", providerReceipt: "ABC123",
  confirmedAt: "2026-09-01T10:00:00.000Z", donorName: "Amina Otieno", donorEmail: "amina@example.test",
  campaign: { title: "Community clinic", slug: "community-clinic" }, receiptEmailedAt: null,
};

describe("fundraising donation receipts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getReceipt.mockResolvedValue(receipt);
  });

  it("generates a downloadable PDF", () => {
    const pdf = generateFundraisingDonationReceiptPdf(receipt);
    expect(pdf.subarray(0, 4).toString("ascii")).toBe("%PDF");
  });

  it("emails a generated attachment after confirmation", async () => {
    await expect(emailFundraisingDonationReceipt("donation-1")).resolves.toMatchObject({ sent: true, provider: "stub" });
    expect(mocks.getReceipt).toHaveBeenCalledWith("donation-1");
    expect(mocks.markEmailed).not.toHaveBeenCalled();
  });

  it("does not email or generate a receipt for an unconfirmed donation", async () => {
    mocks.getReceipt.mockResolvedValue(null);
    await expect(emailFundraisingDonationReceipt("donation-pending")).resolves.toEqual({ sent: false, reason: "DONATION_NOT_CONFIRMED" });
  });
});