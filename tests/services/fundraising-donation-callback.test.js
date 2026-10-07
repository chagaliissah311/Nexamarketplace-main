import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findDonationByProviderReference: vi.fn(),
  findPesapalDonationForCallback: vi.fn(),
  findDonationStatus: vi.fn(),
  updateDonationStatusIfCurrent: vi.fn(),
  verifyStkPayment: vi.fn(),
  getPesapalTransactionStatus: vi.fn(),
  auditCreate: vi.fn(),
  queueReceipt: vi.fn(),
}));

vi.mock("@/modules/fundraising/donation.repository.js", () => ({
  findDonationByProviderReference: mocks.findDonationByProviderReference,
  findPesapalDonationForCallback: mocks.findPesapalDonationForCallback,
  findDonationStatus: mocks.findDonationStatus,
  updateDonationStatusIfCurrent: mocks.updateDonationStatusIfCurrent,
}));
vi.mock("@/lib/mpesaStkQuery", () => ({ verifyStkPayment: mocks.verifyStkPayment }));
vi.mock("@/lib/pesapal", () => ({ getPesapalTransactionStatus: mocks.getPesapalTransactionStatus }));
vi.mock("@/modules/fundraising/donation-events.service.js", () => ({ queueFundraisingDonationReceipt: mocks.queueReceipt }));
vi.mock("@/lib/prisma", () => ({ default: { auditLog: { create: mocks.auditCreate } } }));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ error: vi.fn(), warn: vi.fn() }) } }));

import { settleMpesaFundraisingDonation, settlePesapalFundraisingDonation } from "@/modules/fundraising";

const pendingDonation = (overrides = {}) => ({
  id: "donation-1",
  donorId: "user-1",
  campaignId: "campaign-1",
  amountCents: 15_000n,
  status: "pending",
  paymentProvider: "mpesa",
  providerReference: "mpesa-checkout-1",
  providerReceipt: null,
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.auditCreate.mockImplementation(async ({ data }) => data);
  mocks.queueReceipt.mockResolvedValue({ ids: ["receipt-event-1"] });
});

describe("M-Pesa donation callback", () => {
  it("confirms only after STK query, checkout ID, amount, and receipt match", async () => {
    mocks.findDonationByProviderReference.mockResolvedValue(pendingDonation());
    mocks.verifyStkPayment.mockResolvedValue({ verified: true, result: { CheckoutRequestID: "mpesa-checkout-1", ResultCode: "0" } });
    mocks.findDonationStatus.mockResolvedValue({ id: "donation-1", status: "pending" });
    mocks.updateDonationStatusIfCurrent.mockResolvedValue({ ...pendingDonation(), status: "confirmed", providerReceipt: "QHG123" });

    const result = await settleMpesaFundraisingDonation({
      checkoutRequestId: "mpesa-checkout-1", resultCode: "0", amountKes: 150, receipt: "QHG123", ipAddress: "203.0.113.2",
    });

    expect(mocks.verifyStkPayment).toHaveBeenCalledWith("mpesa-checkout-1");
    expect(mocks.updateDonationStatusIfCurrent).toHaveBeenCalledWith("donation-1", "pending", "confirmed", "QHG123");
    expect(mocks.auditCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: "DONATION_PAYMENT_CONFIRMED" }) }));
    expect(mocks.queueReceipt).toHaveBeenCalledWith("donation-1");
    expect(result).toMatchObject({ handled: true, settled: true, status: "confirmed" });
  });

  it("verifies the provider charge when the donor covers fees", async () => {
    mocks.findDonationByProviderReference.mockResolvedValue(pendingDonation({ chargeAmountCents: 16_000n }));
    mocks.verifyStkPayment.mockResolvedValue({ verified: true, result: { CheckoutRequestID: "mpesa-checkout-1", ResultCode: "0" } });
    mocks.findDonationStatus.mockResolvedValue({ id: "donation-1", status: "pending" });
    mocks.updateDonationStatusIfCurrent.mockResolvedValue({ ...pendingDonation({ chargeAmountCents: 16_000n }), status: "confirmed" });

    const result = await settleMpesaFundraisingDonation({
      checkoutRequestId: "mpesa-checkout-1", resultCode: "0", amountKes: 160, receipt: "QHG123",
    });

    expect(result).toMatchObject({ settled: true, status: "confirmed" });
    expect(mocks.updateDonationStatusIfCurrent).toHaveBeenCalledWith("donation-1", "pending", "confirmed", "QHG123");
  });

  it("audits duplicate callbacks without changing a confirmed donation", async () => {
    mocks.findDonationByProviderReference.mockResolvedValue(pendingDonation({ status: "confirmed" }));
    mocks.verifyStkPayment.mockResolvedValue({ verified: true, result: { CheckoutRequestID: "mpesa-checkout-1", ResultCode: "0" } });

    const result = await settleMpesaFundraisingDonation({
      checkoutRequestId: "mpesa-checkout-1", resultCode: "0", amountKes: 150, receipt: "QHG123",
    });

    expect(result).toMatchObject({ settled: true, alreadyProcessed: true, reason: "DUPLICATE" });
    expect(mocks.updateDonationStatusIfCurrent).not.toHaveBeenCalled();
    expect(mocks.auditCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: "DONATION_CALLBACK_DUPLICATE" }) }));
  });

  it("does not allow a late success to move a failed donation back to confirmed", async () => {
    mocks.findDonationByProviderReference.mockResolvedValue(pendingDonation({ status: "failed" }));
    mocks.verifyStkPayment.mockResolvedValue({ verified: true, result: { CheckoutRequestID: "mpesa-checkout-1", ResultCode: "0" } });

    const result = await settleMpesaFundraisingDonation({
      checkoutRequestId: "mpesa-checkout-1", resultCode: "0", amountKes: 150, receipt: "QHG123",
    });

    expect(result).toMatchObject({ settled: false, alreadyProcessed: false, reason: "OUT_OF_ORDER" });
    expect(mocks.updateDonationStatusIfCurrent).not.toHaveBeenCalled();
    expect(mocks.auditCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: "DONATION_CALLBACK_OUT_OF_ORDER" }) }));
  });

  it("audits an amount mismatch and leaves the donation pending", async () => {
    mocks.findDonationByProviderReference.mockResolvedValue(pendingDonation());
    mocks.verifyStkPayment.mockResolvedValue({ verified: true, result: { CheckoutRequestID: "mpesa-checkout-1", ResultCode: "0" } });

    const result = await settleMpesaFundraisingDonation({
      checkoutRequestId: "mpesa-checkout-1", resultCode: "0", amountKes: 149, receipt: "QHG123",
    });

    expect(result.reason).toBe("DONATION_CALLBACK_AMOUNT_MISMATCH");
    expect(mocks.updateDonationStatusIfCurrent).not.toHaveBeenCalled();
    expect(mocks.auditCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: "DONATION_CALLBACK_AMOUNT_MISMATCH" }) }));
  });

  it("does not confirm when the server STK query returns a different checkout ID", async () => {
    mocks.findDonationByProviderReference.mockResolvedValue(pendingDonation());
    mocks.verifyStkPayment.mockResolvedValue({ verified: true, result: { CheckoutRequestID: "other-checkout", ResultCode: "0" } });

    const result = await settleMpesaFundraisingDonation({
      checkoutRequestId: "mpesa-checkout-1", resultCode: "0", amountKes: 150, receipt: "QHG123",
    });

    expect(result.reason).toBe("DONATION_CALLBACK_UNVERIFIED");
    expect(mocks.updateDonationStatusIfCurrent).not.toHaveBeenCalled();
  });

  it("marks a provider-verified failure failed through the state machine", async () => {
    mocks.findDonationByProviderReference.mockResolvedValue(pendingDonation());
    mocks.verifyStkPayment.mockResolvedValue({ verified: false, result: { CheckoutRequestID: "mpesa-checkout-1", ResultCode: "1032" } });
    mocks.findDonationStatus.mockResolvedValue({ id: "donation-1", status: "pending" });
    mocks.updateDonationStatusIfCurrent.mockResolvedValue({ ...pendingDonation(), status: "failed" });

    const result = await settleMpesaFundraisingDonation({ checkoutRequestId: "mpesa-checkout-1", resultCode: "1032" });

    expect(mocks.updateDonationStatusIfCurrent).toHaveBeenCalledWith("donation-1", "pending", "failed", undefined);
    expect(result).toMatchObject({ handled: true, settled: false, status: "failed" });
  });
});

describe("Pesapal donation callback", () => {
  it("confirms a pending donation after provider status and amount verification", async () => {
    mocks.findPesapalDonationForCallback.mockResolvedValue(pendingDonation({ paymentProvider: "pesapal", providerReference: "pesapal-track-1", providerMerchantReference: "merchant-1" }));
    mocks.getPesapalTransactionStatus.mockResolvedValue({ status_code: 1, order_tracking_id: "pesapal-track-1", merchant_reference: "merchant-1", amount: 150, confirmation_code: "PESA123" });
    mocks.findDonationStatus.mockResolvedValue({ id: "donation-1", status: "pending" });
    mocks.updateDonationStatusIfCurrent.mockResolvedValue({ status: "confirmed" });

    const result = await settlePesapalFundraisingDonation({ trackingId: "pesapal-track-1", ipAddress: "203.0.113.3" });

    expect(mocks.getPesapalTransactionStatus).toHaveBeenCalledWith("pesapal-track-1");
    expect(mocks.updateDonationStatusIfCurrent).toHaveBeenCalledWith("donation-1", "pending", "confirmed", "PESA123");
    expect(result).toMatchObject({ handled: true, settled: true, status: "confirmed" });
  });

  it("audits duplicate callbacks without changing a confirmed donation", async () => {
    mocks.findPesapalDonationForCallback.mockResolvedValue(pendingDonation({ status: "confirmed", paymentProvider: "pesapal", providerReference: "pesapal-track-1", providerMerchantReference: "merchant-1" }));
    mocks.getPesapalTransactionStatus.mockResolvedValue({ status_code: 1, order_tracking_id: "pesapal-track-1", merchant_reference: "merchant-1", amount: 150 });

    const result = await settlePesapalFundraisingDonation({ trackingId: "pesapal-track-1" });

    expect(result).toMatchObject({ settled: true, alreadyProcessed: true, reason: "DUPLICATE" });
    expect(mocks.updateDonationStatusIfCurrent).not.toHaveBeenCalled();
    expect(mocks.auditCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: "DONATION_CALLBACK_DUPLICATE" }) }));
  });

  it("audits amount mismatch and leaves the donation pending", async () => {
    mocks.findPesapalDonationForCallback.mockResolvedValue(pendingDonation({ paymentProvider: "pesapal", providerReference: "pesapal-track-1", providerMerchantReference: "merchant-1" }));
    mocks.getPesapalTransactionStatus.mockResolvedValue({ status_code: 1, order_tracking_id: "pesapal-track-1", merchant_reference: "merchant-1", amount: 149 });

    const result = await settlePesapalFundraisingDonation({ trackingId: "pesapal-track-1" });

    expect(result.reason).toBe("DONATION_CALLBACK_AMOUNT_MISMATCH");
    expect(mocks.updateDonationStatusIfCurrent).not.toHaveBeenCalled();
  });

  it("rejects a provider tracking ID mismatch without changing the donation", async () => {
    mocks.findPesapalDonationForCallback.mockResolvedValue(pendingDonation({ paymentProvider: "pesapal", providerReference: "pesapal-track-1", providerMerchantReference: "merchant-1" }));
    mocks.getPesapalTransactionStatus.mockResolvedValue({ status_code: 1, order_tracking_id: "other-tracking-id", merchant_reference: "merchant-1", amount: 150 });

    const result = await settlePesapalFundraisingDonation({ trackingId: "pesapal-track-1" });

    expect(result.reason).toBe("DONATION_CALLBACK_REFERENCE_MISMATCH");
    expect(mocks.updateDonationStatusIfCurrent).not.toHaveBeenCalled();
  });
});