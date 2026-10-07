import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findDonationForMpesaReconciliation: vi.fn(),
  findDonationForPesapalReconciliation: vi.fn(),
  findDonationStatus: vi.fn(),
  findPesapalDonationForCallback: vi.fn(),
  updateDonationStatusIfCurrent: vi.fn(),
  touchPendingDonationForMpesaReconciliation: vi.fn(),
  touchPendingDonationForPesapalReconciliation: vi.fn(),
  verifyStkPayment: vi.fn(),
  auditCreate: vi.fn(),
}));

vi.mock("@/modules/fundraising/donation.repository.js", () => ({
  findDonationForMpesaReconciliation: mocks.findDonationForMpesaReconciliation,
  findDonationForPesapalReconciliation: mocks.findDonationForPesapalReconciliation,
  findDonationStatus: mocks.findDonationStatus,
  findPesapalDonationForCallback: mocks.findPesapalDonationForCallback,
  updateDonationStatusIfCurrent: mocks.updateDonationStatusIfCurrent,
  touchPendingDonationForMpesaReconciliation: mocks.touchPendingDonationForMpesaReconciliation,
  touchPendingDonationForPesapalReconciliation: mocks.touchPendingDonationForPesapalReconciliation,
}));
vi.mock("@/lib/mpesaStkQuery", () => ({ verifyStkPayment: mocks.verifyStkPayment }));
vi.mock("@/lib/pesapal", () => ({ getPesapalTransactionStatus: vi.fn().mockResolvedValue({ status_code: "1", amount: 150, order_tracking_id: "pesapal-track-1", merchant_reference: "merchant-1", confirmation_code: "CONF-123" }) }));
vi.mock("@/modules/fundraising/donation-events.service.js", () => ({ queueFundraisingDonationReceipt: vi.fn().mockResolvedValue({ ids: ["receipt-event-1"] }) }));
vi.mock("@/lib/prisma", () => ({ default: { auditLog: { create: mocks.auditCreate } } }));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ error: vi.fn(), warn: vi.fn() }) } }));

import { reconcileStaleMpesaDonation } from "@/modules/fundraising";

const donation = {
  id: "donation-1",
  campaignId: "campaign-1",
  status: "pending",
  paymentProvider: "mpesa",
  providerReference: "checkout-1",
  amountCents: 15_000n,
};

describe("stale M-Pesa donation reconciliation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findDonationForMpesaReconciliation.mockResolvedValue(donation);
    mocks.findDonationForPesapalReconciliation.mockResolvedValue({ ...donation, paymentProvider: "pesapal", providerReference: "pesapal-track-1", providerMerchantReference: "merchant-1" });
    mocks.findPesapalDonationForCallback.mockResolvedValue({ ...donation, paymentProvider: "pesapal", providerReference: "pesapal-track-1", providerMerchantReference: "merchant-1" });
    mocks.touchPendingDonationForMpesaReconciliation.mockResolvedValue({ count: 1 });
    mocks.touchPendingDonationForPesapalReconciliation.mockResolvedValue({ count: 1 });
    mocks.auditCreate.mockResolvedValue({ id: "audit-1" });
  });

  it("confirms a donation only after the provider query confirms its checkout", async () => {
    mocks.verifyStkPayment.mockResolvedValue({ verified: true, result: { CheckoutRequestID: "checkout-1", ResultCode: "0" } });
    mocks.findDonationStatus.mockResolvedValue({ id: "donation-1", status: "pending" });
    mocks.updateDonationStatusIfCurrent.mockResolvedValue({ ...donation, status: "confirmed" });

    await expect(reconcileStaleMpesaDonation("donation-1")).resolves.toMatchObject({ reconciled: true, status: "confirmed" });
    expect(mocks.verifyStkPayment).toHaveBeenCalledWith("checkout-1");
    expect(mocks.updateDonationStatusIfCurrent).toHaveBeenCalledWith("donation-1", "pending", "confirmed", undefined);
  });

  it("marks a provider-reported terminal failure through the state machine", async () => {
    mocks.verifyStkPayment.mockResolvedValue({ verified: false, result: { CheckoutRequestID: "checkout-1", ResultCode: "1032" } });
    mocks.findDonationStatus.mockResolvedValue({ id: "donation-1", status: "pending" });
    mocks.updateDonationStatusIfCurrent.mockResolvedValue({ ...donation, status: "failed" });

    await expect(reconcileStaleMpesaDonation("donation-1")).resolves.toMatchObject({ reconciled: true, status: "failed" });
    expect(mocks.updateDonationStatusIfCurrent).toHaveBeenCalledWith("donation-1", "pending", "failed", undefined);
  });

  it("leaves an unresolved provider status pending and refreshes its stale timestamp", async () => {
    mocks.verifyStkPayment.mockResolvedValue({ verified: false, result: { CheckoutRequestID: "checkout-1" } });

    await expect(reconcileStaleMpesaDonation("donation-1")).resolves.toMatchObject({ reconciled: false, reason: "PROVIDER_STATUS_PENDING" });
    expect(mocks.touchPendingDonationForMpesaReconciliation).toHaveBeenCalledWith("donation-1");
    expect(mocks.updateDonationStatusIfCurrent).not.toHaveBeenCalled();
  });

  it("does not settle when the provider query returns another checkout ID", async () => {
    mocks.verifyStkPayment.mockResolvedValue({ verified: true, result: { CheckoutRequestID: "other-checkout", ResultCode: "0" } });

    await expect(reconcileStaleMpesaDonation("donation-1")).resolves.toMatchObject({ reconciled: false, reason: "CHECKOUT_ID_MISMATCH" });
    expect(mocks.updateDonationStatusIfCurrent).not.toHaveBeenCalled();
  });

  it("does not settle a known provider amount mismatch", async () => {
    mocks.verifyStkPayment.mockResolvedValue({ verified: true, result: { CheckoutRequestID: "checkout-1", ResultCode: "0", Amount: 149 } });

    await expect(reconcileStaleMpesaDonation("donation-1")).resolves.toMatchObject({ reconciled: false, reason: "AMOUNT_MISMATCH" });
    expect(mocks.updateDonationStatusIfCurrent).not.toHaveBeenCalled();
  });

  it("skips donations that are no longer pending M-Pesa transactions", async () => {
    mocks.findDonationForMpesaReconciliation.mockResolvedValue({ ...donation, status: "confirmed" });

    await expect(reconcileStaleMpesaDonation("donation-1")).resolves.toMatchObject({ reconciled: false });
    expect(mocks.verifyStkPayment).not.toHaveBeenCalled();
  });

  it("alerts the retrying job when a stale donation has no provider checkout reference", async () => {
    mocks.findDonationForMpesaReconciliation.mockResolvedValue({ ...donation, providerReference: null });

    await expect(reconcileStaleMpesaDonation("donation-1")).rejects.toThrow("MPESA_DONATION_CHECKOUT_REFERENCE_MISSING");
    expect(mocks.touchPendingDonationForMpesaReconciliation).toHaveBeenCalledWith("donation-1");
    expect(mocks.verifyStkPayment).not.toHaveBeenCalled();
  });

  it("reconciles stale Pesapal donations through the provider-verifying callback flow", async () => {
    const settlePesapalFundraisingDonation = await import("@/modules/fundraising").then((mod) => mod.settlePesapalFundraisingDonation);
    const donationWithPesapal = { ...donation, paymentProvider: "pesapal", providerReference: "pesapal-track-1", providerMerchantReference: "merchant-1", amountCents: 15_000n };
    mocks.findPesapalDonationForCallback.mockResolvedValue(donationWithPesapal);

    await expect(settlePesapalFundraisingDonation({ trackingId: "pesapal-track-1", merchantReference: "merchant-1" })).resolves.toMatchObject({ settled: true });
  });
});