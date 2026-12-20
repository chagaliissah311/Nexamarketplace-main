import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getPayHeroTransactionStatus: vi.fn(),
  settlePayHeroFundraisingDonation: vi.fn(),
  settlePayHeroContribution: vi.fn(),
  settlePayHeroOrders: vi.fn(),
  handleVotePaymentSuccess: vi.fn(),
  queueOrderFulfillment: vi.fn(),
  reconcileServiceBookingPaymentCallback: vi.fn(),
  reconcilePayHeroStayPayment: vi.fn(),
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
vi.mock("@/modules/stays/index.js", () => ({ reconcilePayHeroStayPayment: mocks.reconcilePayHeroStayPayment }));

const { POST } = await import("@/app/api/payhero/callback/route.js");

function callbackRequest(reference, providerReference = "provider-1", status = "SUCCESS") {
  return new Request("http://localhost/api/payhero/callback", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ response: { ExternalReference: reference, reference: providerReference, Status: status, Amount: 750, MpesaReceiptNumber: "receipt-1", Phone: "254712345678", CheckoutRequestID: "checkout-1" } }),
  });
}

describe("PayHero callback compatibility", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.settlePayHeroFundraisingDonation.mockResolvedValue(null);
    mocks.settlePayHeroContribution.mockResolvedValue(null);
    mocks.settlePayHeroOrders.mockResolvedValue({ settled: true, capacityExceeded: false, orderIds: ["order-1"] });
    mocks.reconcilePayHeroStayPayment.mockResolvedValue(null);
  });

  it("routes stay references through provider-verified stay settlement", async () => {
    mocks.reconcilePayHeroStayPayment.mockResolvedValue({ handled: true, settled: true });
    const response = await POST(callbackRequest("STAY-attempt-1", "provider-1"));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ received: true, settled: true });
    expect(mocks.reconcilePayHeroStayPayment).toHaveBeenCalledWith(
      ["STAY-attempt-1", "provider-1"],
      { getStatus: mocks.getPayHeroTransactionStatus },
    );
    expect(mocks.settlePayHeroOrders).not.toHaveBeenCalled();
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

  it("queries PayHero before settling a complete successful vote callback", async () => {
    mocks.getPayHeroTransactionStatus.mockResolvedValue({
      response: { ExternalReference: "VOTE-vote_1-123", reference: "provider-1", Status: "SUCCESS" },
    });
    mocks.handleVotePaymentSuccess.mockResolvedValue({ success: true, voteCountAdded: 1 });

    const response = await POST(callbackRequest("VOTE-vote_1-123"));

    expect(response.status).toBe(200);
    expect(mocks.getPayHeroTransactionStatus).toHaveBeenCalledWith("provider-1");
    expect(mocks.handleVotePaymentSuccess).toHaveBeenCalledWith(expect.objectContaining({
      checkoutRequestId: "checkout-1",
      callbackAmount: 750,
      callbackPhone: "254712345678",
      mpesaReceipt: "receipt-1",
      expectedMerchantReference: "VOTE-vote_1-123",
      expectedProviderReference: "provider-1",
    }));
  });

  it("settles a vote when PayHero returns lowercase status inside its response envelope", async () => {
    mocks.getPayHeroTransactionStatus.mockResolvedValue({
      response: { external_reference: "VOTE-vote_1-123", reference: "provider-1", status: "SUCCESS" },
    });
    mocks.handleVotePaymentSuccess.mockResolvedValue({ success: true, voteCountAdded: 1 });

    const response = await POST(callbackRequest("VOTE-vote_1-123", "provider-1", "PENDING"));

    expect(response.status).toBe(200);
    expect(mocks.handleVotePaymentSuccess).toHaveBeenCalledWith(expect.objectContaining({
      checkoutRequestId: "checkout-1",
      callbackAmount: 750,
      callbackPhone: "254712345678",
      mpesaReceipt: "receipt-1",
      expectedMerchantReference: "VOTE-vote_1-123",
    }));
  });

  it("does not settle a successful-looking callback when PayHero reports pending", async () => {
    mocks.getPayHeroTransactionStatus.mockResolvedValue({
      response: { ExternalReference: "VOTE-vote_1-123", reference: "provider-1", Status: "PENDING" },
    });

    const response = await POST(callbackRequest("VOTE-vote_1-123"));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ received: true, settled: false, status: "PENDING" });
    expect(mocks.getPayHeroTransactionStatus).toHaveBeenCalledWith("provider-1");
    expect(mocks.handleVotePaymentSuccess).not.toHaveBeenCalled();
  });

  it("does not settle when PayHero status omits the merchant reference", async () => {
    mocks.getPayHeroTransactionStatus.mockResolvedValue({
      response: { reference: "provider-1", Status: "SUCCESS" },
    });

    const response = await POST(callbackRequest("VOTE-vote_1-123"));

    expect(response.status).toBe(400);
    expect(mocks.handleVotePaymentSuccess).not.toHaveBeenCalled();
  });

  it("does not settle when the provider confirms a different merchant reference", async () => {
    mocks.getPayHeroTransactionStatus.mockResolvedValue({
      response: { ExternalReference: "VOTE-someone-else-123", reference: "provider-1", Status: "SUCCESS" },
    });

    const response = await POST(callbackRequest("VOTE-vote_1-123"));

    expect(response.status).toBe(400);
    expect(mocks.handleVotePaymentSuccess).not.toHaveBeenCalled();
  });

  it("uses callback details omitted by status lookup only after matching provider success", async () => {
    mocks.getPayHeroTransactionStatus.mockResolvedValue({
      response: { ExternalReference: "VOTE-vote_1-123", reference: "provider-1", Status: "SUCCESS" },
    });
    mocks.handleVotePaymentSuccess.mockResolvedValue({ success: true, voteCountAdded: 1 });

    const response = await POST(callbackRequest("VOTE-vote_1-123", "provider-1", "PENDING"));

    expect(response.status).toBe(200);
    expect(mocks.getPayHeroTransactionStatus).toHaveBeenCalledWith("provider-1");
    expect(mocks.handleVotePaymentSuccess).toHaveBeenCalledWith(expect.objectContaining({
      checkoutRequestId: "checkout-1",
      callbackAmount: 750,
      callbackPhone: "254712345678",
      mpesaReceipt: "receipt-1",
      expectedMerchantReference: "VOTE-vote_1-123",
    }));
  });

  it("does not count a vote while PayHero still reports a pending payment", async () => {
    mocks.getPayHeroTransactionStatus.mockResolvedValue({ response: { Status: "PENDING" } });
    const response = await POST(callbackRequest("VOTE-vote_1-123", "provider-1", "PENDING"));

    expect(response.status).toBe(200);
    expect(mocks.handleVotePaymentSuccess).not.toHaveBeenCalled();
  });
});
