import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getPayHeroTransactionStatus: vi.fn(),
  settlePayHeroOrders: vi.fn(),
  handleVotePaymentSuccess: vi.fn(),
  queueOrderFulfillment: vi.fn(),
  reconcileServiceBookingPaymentCallback: vi.fn(),
}));

vi.mock("@/lib/payhero", () => ({ getPayHeroTransactionStatus: mocks.getPayHeroTransactionStatus }));
vi.mock("@/modules/payments", () => ({ settlePayHeroOrders: mocks.settlePayHeroOrders }));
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

describe("PayHero callback compatibility", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.settlePayHeroOrders.mockResolvedValue({ settled: true, capacityExceeded: false, orderIds: ["order-1"] });
  });

  it("settles existing order callbacks without querying booking-payment storage", async () => {
    const response = await POST(callbackRequest("NEXA-order-1-123"));

    expect(response.status).toBe(200);
    expect(mocks.reconcileServiceBookingPaymentCallback).not.toHaveBeenCalled();
    expect(mocks.settlePayHeroOrders).toHaveBeenCalledWith(["NEXA-order-1-123", "provider-1"], 750, "receipt-1", "254712345678");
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
});