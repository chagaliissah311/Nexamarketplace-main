import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getPayHeroTransactionStatus: vi.fn(),
  settlePayHeroFundraisingDonation: vi.fn(),
  settlePayHeroContribution: vi.fn(),
  settlePayHeroOrders: vi.fn(),
  handleVotePaymentSuccess: vi.fn(),
  queueOrderFulfillment: vi.fn(),
  reconcileServiceBookingPaymentCallback: vi.fn(),
}));

vi.mock("@/lib/payhero", () => ({ getPayHeroTransactionStatus: mocks.getPayHeroTransactionStatus }));
vi.mock("@/modules/payments", () => ({ settlePayHeroOrders: mocks.settlePayHeroOrders }));
vi.mock("@/modules/fundraising", () => ({
  settlePayHeroFundraisingDonation: mocks.settlePayHeroFundraisingDonation,
  FUNDRAISING_CAMPAIGNS_TAG: "fundraising",
  fundraisingActivityTag: vi.fn(),
}));
vi.mock("@/modules/contributions", () => ({ settlePayHeroContribution: mocks.settlePayHeroContribution }));
vi.mock("@/modules/voting", () => ({ handleVotePaymentSuccess: mocks.handleVotePaymentSuccess }));
vi.mock("@/modules/orders/order-fulfillment.js", () => ({ queueOrderFulfillment: mocks.queueOrderFulfillment }));
vi.mock("@/modules/service-bookings", () => ({ reconcileServiceBookingPaymentCallback: mocks.reconcileServiceBookingPaymentCallback }));

const { POST } = await import("@/app/api/payhero/callback/route.js");

function callbackRequest(reference, providerReference = "provider-1") {
  return new Request("http://localhost/api/payhero/callback", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ response: { ExternalReference: reference, reference: providerReference, Status: "SUCCESS", Amount: 750, MpesaReceiptNumber: "receipt-1", Phone: "254712345678" } }),
  });
}

function voteCallbackRequest(reference) {
  return new Request("http://localhost/api/payhero/callback", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ response: { ExternalReference: reference, reference: "provider-vote-1", Status: "SUCCESS", Amount: 20, MpesaReceiptNumber: "receipt-vote-1", Phone: "254712345678", CheckoutRequestID: "checkout-vote-1" } }),
  });
}

describe("PayHero callback compatibility", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.settlePayHeroFundraisingDonation.mockResolvedValue(null);
    mocks.settlePayHeroContribution.mockResolvedValue(null);
    mocks.settlePayHeroOrders.mockResolvedValue({ settled: true, capacityExceeded: false, orderIds: ["order-1"] });
  });

  it("settles existing order callbacks without querying booking-payment storage", async () => {
    const response = await POST(callbackRequest("NEXA-order-1-123"));

    expect(response.status).toBe(200);
    expect(mocks.reconcileServiceBookingPaymentCallback).not.toHaveBeenCalled();
    expect(mocks.settlePayHeroOrders).toHaveBeenCalledWith(["NEXA-order-1-123", "provider-1"]);
    expect(mocks.queueOrderFulfillment).toHaveBeenCalledWith(["order-1"]);
  });

  it("routes service-booking references only through verified booking settlement", async () => {
    mocks.reconcileServiceBookingPaymentCallback.mockResolvedValue({ settled: true, paymentType: "DEPOSIT" });
    const response = await POST(callbackRequest("SBP-attempt-1"));
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result).toMatchObject({ received: true, settled: true, paymentType: "DEPOSIT" });
    expect(mocks.reconcileServiceBookingPaymentCallback).toHaveBeenCalledWith(["SBP-attempt-1", "provider-1"]);
    expect(mocks.settlePayHeroOrders).not.toHaveBeenCalled();
  });

  it("reconciles a balance callback containing only the stored provider reference", async () => {
    mocks.reconcileServiceBookingPaymentCallback.mockResolvedValue({ settled: true, paymentType: "BALANCE" });
    const response = await POST(callbackRequest(undefined));
    expect(await response.json()).toMatchObject({ settled: true, paymentType: "BALANCE" });
    expect(mocks.reconcileServiceBookingPaymentCallback).toHaveBeenCalledWith(["provider-1"]);
    expect(mocks.settlePayHeroOrders).not.toHaveBeenCalled();
  });

  it("recognizes booking references inside a data envelope", async () => {
    mocks.reconcileServiceBookingPaymentCallback.mockResolvedValue({ settled: true });
    const request = new Request("http://localhost/api/payhero/callback", { method: "POST", body: JSON.stringify({ data: { external_reference: "SBP-PH-balance", reference: "provider-1" } }) });
    expect((await POST(request)).status).toBe(200);
    expect(mocks.reconcileServiceBookingPaymentCallback).toHaveBeenCalledWith(["SBP-PH-balance", "provider-1"]);
  });

  it("falls through to orders when a provider-only reference is not a booking", async () => {
    mocks.reconcileServiceBookingPaymentCallback.mockResolvedValue(null);
    await POST(callbackRequest(undefined));
    expect(mocks.settlePayHeroOrders).toHaveBeenCalled();
  });

  it("verifies successful vote callbacks with PayHero before settling", async () => {
    const merchantReference = "VOTE-vote-1-123";
    mocks.getPayHeroTransactionStatus.mockResolvedValue({
      response: {
        ExternalReference: merchantReference,
        reference: "provider-vote-1",
        Status: "SUCCESS",
        Amount: 20,
        MpesaReceiptNumber: "receipt-vote-1",
        Phone: "254712345678",
        CheckoutRequestID: "checkout-vote-1",
      },
    });
    mocks.handleVotePaymentSuccess.mockResolvedValue({ success: true });

    const response = await POST(voteCallbackRequest(merchantReference));

    expect(response.status).toBe(200);
    expect(mocks.getPayHeroTransactionStatus).toHaveBeenCalledWith("provider-vote-1");
    expect(mocks.handleVotePaymentSuccess).toHaveBeenCalledWith(expect.objectContaining({
      checkoutRequestId: "checkout-vote-1",
      mpesaReceipt: "receipt-vote-1",
      expectedMerchantReference: merchantReference,
      callbackAmount: 20,
      callbackPhone: "254712345678",
    }));
  });

  it("does not settle a vote when PayHero reports that its transaction is pending", async () => {
    const merchantReference = "VOTE-vote-1-123";
    mocks.getPayHeroTransactionStatus.mockResolvedValue({
      response: { ExternalReference: merchantReference, reference: "provider-vote-1", Status: "PENDING" },
    });

    const response = await POST(voteCallbackRequest(merchantReference));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ received: true, settled: false, status: "PENDING" });
    expect(mocks.handleVotePaymentSuccess).not.toHaveBeenCalled();
  });

  it("rejects a vote callback when PayHero returns a different merchant reference", async () => {
    mocks.getPayHeroTransactionStatus.mockResolvedValue({
      response: { ExternalReference: "VOTE-other-1", reference: "provider-vote-1", Status: "SUCCESS" },
    });

    const response = await POST(voteCallbackRequest("VOTE-vote-1-123"));

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ reason: "PAYMENT_REFERENCE_MISMATCH" });
    expect(mocks.handleVotePaymentSuccess).not.toHaveBeenCalled();
  });
});
