import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findBookableService: vi.fn(),
  findServiceBooking: vi.fn(),
  listServiceBookings: vi.fn(),
  transitionServiceBooking: vi.fn(),
  upsertServiceBooking: vi.fn(),
  findServiceBookingForPayment: vi.fn(), reserveServiceBookingPayment: vi.fn(),
  saveServiceBookingProviderReference: vi.fn(), failServiceBookingPayment: vi.fn(),
  findServiceBookingPaymentByReferences: vi.fn(), settleServiceBookingPayment: vi.fn(),
}));

const provider = vi.hoisted(() => ({ initiatePayHeroPayment: vi.fn(), validatePayHeroPayment: vi.fn(), getPayHeroTransactionStatus: vi.fn() }));
const nexaPay = vi.hoisted(() => ({ getNexaPayPaymentStatus: vi.fn(), initiateNexaPayStkPush: vi.fn(), normalizeNexaPayPhone: vi.fn() }));
const pesapal = vi.hoisted(() => ({ getPesapalConfig: vi.fn(), normalizePesapalBillingAddress: vi.fn(), submitPesapalOrder: vi.fn(), getPesapalTransactionStatus: vi.fn() }));
const stkQuery = vi.hoisted(() => ({ verifyStkPayment: vi.fn() }));
vi.mock("@/lib/payhero", () => provider);
vi.mock("@/lib/nexaPay", () => nexaPay);
vi.mock("@/lib/pesapal", () => pesapal);
vi.mock("@/lib/mpesaStkQuery", () => stkQuery);
vi.mock("@/lib/paymentProviderAvailability", () => ({
  isPaymentProviderEnabled: (provider) => ["PAYHERO", "NEXAPAY"].includes(provider),
}));
vi.mock("@/modules/service-bookings/service-bookings.repository.js", () => mocks);

const { createServiceBooking, updateServiceBooking, initiateServiceBookingPayment, reconcileMpesaServiceBookingCallback, reconcileServiceBookingPaymentCallback } = await import("@/modules/service-bookings/index.js");

describe("service booking installment terms", () => {
  beforeEach(() => vi.clearAllMocks());

  it("calculates the deposit as half rounded up to a whole KES", async () => {
    mocks.findServiceBooking.mockResolvedValue({ id: "booking-1", status: "INQUIRY", buyerId: "buyer-1", sellerId: "seller-1" });
    mocks.transitionServiceBooking.mockImplementation(async (_id, _status, update) => update);

    const booking = await updateServiceBooking("seller-1", { bookingId: "booking-1", status: "QUOTED", quotedAmount: 101 });

    expect(booking.quotedAmount).toBe(101);
    expect(booking.depositAmount).toBe(51);
  });

  it("rejects fractional and too-small quotes", async () => {
    mocks.findServiceBooking.mockResolvedValue({ id: "booking-1", status: "INQUIRY", buyerId: "buyer-1", sellerId: "seller-1" });

    await expect(updateServiceBooking("seller-1", { bookingId: "booking-1", status: "QUOTED", quotedAmount: 20.5 })).rejects.toThrow("INVALID_QUOTE");
    await expect(updateServiceBooking("seller-1", { bookingId: "booking-1", status: "QUOTED", quotedAmount: 19 })).rejects.toThrow("INVALID_QUOTE");
  });

  it("allows an authorized store manager to quote a service for that store", async () => {
    mocks.findServiceBooking.mockResolvedValue({
      id: "booking-1",
      storeId: "landlord-store",
      status: "INQUIRY",
      buyerId: "buyer-1",
      sellerId: "landlord-owner",
    });
    mocks.transitionServiceBooking.mockImplementation(async (_id, _status, update) => update);

    await expect(updateServiceBooking("manager-1", {
      bookingId: "booking-1",
      status: "QUOTED",
      quotedAmount: 100,
    }, "landlord-store")).resolves.toMatchObject({ status: "QUOTED", quotedAmount: 100 });
  });

  it("does not allow a manager of a different store to modify a service booking", async () => {
    mocks.findServiceBooking.mockResolvedValue({
      id: "booking-1",
      storeId: "landlord-store",
      status: "INQUIRY",
      buyerId: "buyer-1",
      sellerId: "landlord-owner",
    });

    await expect(updateServiceBooking("manager-1", {
      bookingId: "booking-1",
      status: "QUOTED",
      quotedAmount: 100,
    }, "another-store")).rejects.toThrow("FORBIDDEN");
  });

  it("rejects an owner trying to book their own service", async () => {
    mocks.findBookableService.mockResolvedValue({
      id: "product-1",
      isAvailable: true,
      category: "MUSIC",
      type: "IN_PERSON_SESSION",
      isCustomService: true,
      store: { id: "store-1", userId: "seller-1", isActive: true },
    });

    await expect(createServiceBooking("seller-1", { productId: "product-1", idempotencyKey: "request-1" })).rejects.toThrow("OWN_SERVICE");
    expect(mocks.upsertServiceBooking).not.toHaveBeenCalled();
  });

  it("does not allow starting work before deposit confirmation", async () => {
    mocks.findServiceBooking.mockResolvedValue({ id: "booking-1", status: "DEPOSIT_PENDING", buyerId: "buyer-1", sellerId: "seller-1", quotedAmount: 100, depositAmount: 50 });

    await expect(updateServiceBooking("seller-1", { bookingId: "booking-1", status: "IN_PROGRESS" })).rejects.toThrow("INVALID_TRANSITION");
  });

  it("does not allow completion before balance payment", async () => {
    mocks.findServiceBooking.mockResolvedValue({ id: "booking-1", status: "DELIVERED", buyerId: "buyer-1", sellerId: "seller-1", quotedAmount: 100, depositAmount: 50 });

    await expect(updateServiceBooking("buyer-1", { bookingId: "booking-1", status: "COMPLETED" })).rejects.toThrow("INVALID_TRANSITION");
  });
});

describe("booking acceptance and payment verification", () => {
  const booking = { id: "booking-1", status: "DEPOSIT_PENDING", buyerId: "buyer-1", sellerId: "seller-1", quotedAmount: 101, depositAmount: 51 };
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.findServiceBookingForPayment.mockResolvedValue(booking);
    mocks.reserveServiceBookingPayment.mockResolvedValue({ payment: { id: "payment-1" } });
    nexaPay.initiateNexaPayStkPush.mockResolvedValue({ checkoutRequestId: "nexa-checkout-1" });
    nexaPay.normalizeNexaPayPhone.mockReturnValue("254712345678");
    provider.validatePayHeroPayment.mockReturnValue({ normalizedPhone: "254712345678" });
    mocks.findServiceBookingPaymentByReferences.mockResolvedValue({ id: "payment-1", payheroReference: "SBP-1", providerReference: "provider-1", status: "PROCESSING" });
    pesapal.getPesapalConfig.mockReturnValue({ ipnId: "ipn-1" });
    pesapal.normalizePesapalBillingAddress.mockReturnValue({ email_address: "buyer@example.test" });
    pesapal.submitPesapalOrder.mockResolvedValue({ order_tracking_id: "pesapal-track-1", redirect_url: "https://pesapal.example/checkout" });
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  it("makes the deposit payable immediately when the buyer accepts the quote", async () => {
    mocks.findServiceBooking.mockResolvedValue({ ...booking, status: "QUOTED" });
    await updateServiceBooking("buyer-1", { bookingId: booking.id, status: "ACCEPTED" });
    expect(mocks.transitionServiceBooking).toHaveBeenCalledWith(booking.id, "QUOTED", expect.objectContaining({ status: "DEPOSIT_PENDING", acceptedAt: expect.any(Date) }));
  });
  it("requires the buyer to approve delivered work", async () => {
    mocks.findServiceBooking.mockResolvedValue({ ...booking, status: "DELIVERED" });
    await expect(updateServiceBooking("seller-1", { bookingId: booking.id, status: "BALANCE_PENDING" })).rejects.toThrow("BUYER_REQUIRED");
    await updateServiceBooking("buyer-1", { bookingId: booking.id, status: "BALANCE_PENDING" });
    expect(mocks.transitionServiceBooking).toHaveBeenCalledWith(booking.id, "DELIVERED", expect.objectContaining({ workAcceptedAt: expect.any(Date) }));
  });
  it("defaults to Nexus Pay for the deposit and stores the provider reference", async () => {
    const result = await initiateServiceBookingPayment("buyer-1", booking.id, "DEPOSIT", "0712345678", "https://example.test");
    expect(nexaPay.initiateNexaPayStkPush).toHaveBeenCalledWith(expect.objectContaining({
      amount: 51,
      phone: "254712345678",
      accountReference: expect.stringMatching(/^SBP-NX-/),
    }));
    expect(result).toMatchObject({ provider: "NEXAPAY", checkoutRequestId: "nexa-checkout-1" });
    expect(mocks.saveServiceBookingProviderReference).toHaveBeenCalledWith("payment-1", "nexa-checkout-1");
  });
  it("charges exactly the remaining balance after approval", async () => {
    mocks.findServiceBookingForPayment.mockResolvedValue({ ...booking, status: "BALANCE_PENDING" });
    await initiateServiceBookingPayment("buyer-1", booking.id, "BALANCE", "0712345678", "https://example.test");
    expect(nexaPay.initiateNexaPayStkPush).toHaveBeenCalledWith(expect.objectContaining({ amount: 50 }));
  });
  it("creates a Nexus Pay checkout for the selected installment", async () => {
    const result = await initiateServiceBookingPayment("buyer-1", booking.id, "DEPOSIT", "0712345678", "https://example.test", "NEXAPAY");

    expect(result).toMatchObject({ provider: "NEXAPAY", amount: 51, checkoutRequestId: "nexa-checkout-1" });
    expect(nexaPay.initiateNexaPayStkPush).toHaveBeenCalledWith(expect.objectContaining({
      amount: 51,
      accountReference: expect.stringMatching(/^SBP-NX-/),
    }));
    expect(mocks.saveServiceBookingProviderReference).toHaveBeenCalledWith("payment-1", "nexa-checkout-1");
  });
  it("routes legacy M-Pesa provider selections through Nexus Pay", async () => {
    const result = await initiateServiceBookingPayment("buyer-1", booking.id, "DEPOSIT", "0712345678", "https://example.test", "MPESA");

    expect(result.provider).toBe("NEXAPAY");
    expect(nexaPay.initiateNexaPayStkPush).toHaveBeenCalled();
    expect(mocks.saveServiceBookingProviderReference).toHaveBeenCalledWith("payment-1", "nexa-checkout-1");
  });
  it("rejects another buyer and premature balance collection", async () => {
    await expect(initiateServiceBookingPayment("other", booking.id, "DEPOSIT", "0712345678", "https://example.test")).rejects.toThrow("FORBIDDEN");
    await expect(initiateServiceBookingPayment("buyer-1", booking.id, "BALANCE", "0712345678", "https://example.test")).rejects.toThrow("PAYMENT_NOT_DUE");
    expect(nexaPay.initiateNexaPayStkPush).not.toHaveBeenCalled();
  });
  it("keeps uncertain network errors pending to prevent a second charge", async () => {
    nexaPay.initiateNexaPayStkPush.mockRejectedValue(new Error("timeout"));
    await expect(initiateServiceBookingPayment("buyer-1", booking.id, "DEPOSIT", "0712345678", "https://example.test")).rejects.toThrow("timeout");
    expect(mocks.failServiceBookingPayment).not.toHaveBeenCalled();
  });
  it("permits retry only after a definite provider rejection", async () => {
    nexaPay.initiateNexaPayStkPush.mockRejectedValue(Object.assign(new Error("rejected"), { paymentRejected: true }));
    await expect(initiateServiceBookingPayment("buyer-1", booking.id, "DEPOSIT", "0712345678", "https://example.test")).rejects.toThrow("rejected");
    expect(mocks.failServiceBookingPayment).toHaveBeenCalledWith("payment-1", expect.stringMatching(/^SBP-/));
  });
  it("uses authenticated provider data rather than callback fields", async () => {
    provider.getPayHeroTransactionStatus.mockResolvedValue({ status: "SUCCESS", external_reference: "SBP-1", amount: 51, provider_reference: "RECEIPT-1" });
    await reconcileServiceBookingPaymentCallback(["SBP-1"]);
    expect(provider.getPayHeroTransactionStatus).toHaveBeenCalledWith("provider-1");
    expect(mocks.settleServiceBookingPayment).toHaveBeenCalledWith(["SBP-1"], 51, "RECEIPT-1", undefined);
  });
  it("settles Pesapal using the server-verified transaction status", async () => {
    mocks.findServiceBookingPaymentByReferences.mockResolvedValue({ id: "payment-1", payheroReference: "SBP-PP-1", providerReference: "pesapal-track-1", status: "PROCESSING" });
    pesapal.getPesapalTransactionStatus.mockResolvedValue({ status_code: 1, amount: 51, merchant_reference: "SBP-PP-1", confirmation_code: "PESA-RECEIPT-1" });

    await reconcileServiceBookingPaymentCallback(["pesapal-track-1", "SBP-PP-1"]);

    expect(mocks.settleServiceBookingPayment).toHaveBeenCalledWith(["SBP-PP-1"], 51, "PESA-RECEIPT-1", undefined);
  });
  it("reconciles Nexus Pay installments through Nexus Pay status, not PayHero", async () => {
    mocks.findServiceBookingPaymentByReferences.mockResolvedValue({
      id: "payment-1",
      payheroReference: "SBP-NX-1",
      providerReference: "nexapay-checkout-1",
      status: "PROCESSING",
    });
    nexaPay.getNexaPayPaymentStatus.mockResolvedValue({
      status: "completed",
      checkoutRequestId: "nexapay-checkout-1",
      accountReference: "SBP-NX-1",
      amount: 51,
      mpesaReceiptNumber: "NEXA-RECEIPT-1",
      phoneNumber: "254712345678",
    });
    mocks.settleServiceBookingPayment.mockResolvedValue({ settled: true });

    await reconcileServiceBookingPaymentCallback(["SBP-NX-1"]);

    expect(nexaPay.getNexaPayPaymentStatus).toHaveBeenCalledWith("nexapay-checkout-1");
    expect(provider.getPayHeroTransactionStatus).not.toHaveBeenCalled();
    expect(mocks.settleServiceBookingPayment).toHaveBeenCalledWith(["SBP-NX-1"], 51, "NEXA-RECEIPT-1", "254712345678");
  });
  it("settles direct M-Pesa only after STK query verification", async () => {
    mocks.findServiceBookingPaymentByReferences.mockResolvedValue({ id: "payment-1", payheroReference: "SBP-MP-1", providerReference: "checkout-1", status: "PROCESSING" });
    stkQuery.verifyStkPayment.mockResolvedValue({ verified: true, result: { CheckoutRequestID: "checkout-1", ResultCode: "0" } });
    mocks.settleServiceBookingPayment.mockResolvedValue({ settled: true, bookingId: "booking-1", paymentType: "DEPOSIT" });

    const result = await reconcileMpesaServiceBookingCallback("checkout-1", "0", { amount: 51, receipt: "MPESA-RECEIPT-1", phone: 254712345678 });

    expect(result).toMatchObject({ handled: "service-booking", settled: true });
    expect(stkQuery.verifyStkPayment).toHaveBeenCalledWith("checkout-1");
    expect(mocks.settleServiceBookingPayment).toHaveBeenCalledWith(["SBP-MP-1"], 51, "MPESA-RECEIPT-1", 254712345678);
  });
  it("rejects provider reference mismatches", async () => {
    provider.getPayHeroTransactionStatus.mockResolvedValue({ status: "SUCCESS", external_reference: "other", amount: 51 });
    await expect(reconcileServiceBookingPaymentCallback(["SBP-1"])).rejects.toThrow("PAYMENT_REFERENCE_MISMATCH");
    expect(mocks.settleServiceBookingPayment).not.toHaveBeenCalled();
  });
  it("recovers a lost initiation response only from a verified matching external reference", async () => {
    mocks.findServiceBookingPaymentByReferences.mockResolvedValue({ id: "payment-1", payheroReference: "SBP-1", status: "PROCESSING" });
    provider.getPayHeroTransactionStatus.mockResolvedValue({ status: "SUCCESS", external_reference: "SBP-1", amount: 51, provider_reference: "receipt" });
    await reconcileServiceBookingPaymentCallback(["SBP-1", "provider-1"]);
    expect(mocks.saveServiceBookingProviderReference).toHaveBeenCalledWith("payment-1", "provider-1");
    expect(mocks.settleServiceBookingPayment).toHaveBeenCalledWith(["SBP-1"], 51, "receipt", undefined);
  });
  it("does not bind an unrelated successful transaction after a timeout", async () => {
    mocks.findServiceBookingPaymentByReferences.mockResolvedValue({ id: "payment-1", payheroReference: "SBP-1", status: "PROCESSING" });
    provider.getPayHeroTransactionStatus.mockResolvedValue({ status: "SUCCESS", amount: 51, provider_reference: "receipt" });
    await expect(reconcileServiceBookingPaymentCallback(["SBP-1", "provider-1"])).rejects.toThrow("PAYMENT_REFERENCE_MISMATCH");
    expect(mocks.settleServiceBookingPayment).not.toHaveBeenCalled();
  });
  it("does not settle an unverified payment", async () => {
    provider.getPayHeroTransactionStatus.mockResolvedValue({ status: "PENDING" });
    expect(await reconcileServiceBookingPaymentCallback(["SBP-1"])).toEqual({ settled: false, status: "PENDING" });
    expect(mocks.settleServiceBookingPayment).not.toHaveBeenCalled();
  });
});
