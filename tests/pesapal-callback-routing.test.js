import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  settlePesapalPayment: vi.fn(),
  settlePesapalVote: vi.fn(),
  settlePesapalContribution: vi.fn(),
  settlePesapalFundraisingDonation: vi.fn(),
  reconcileServiceBookingPaymentCallback: vi.fn(),
  settlePesapalStayPayment: vi.fn(),
  recordUnmatchedPesapalPayment: vi.fn(),
  reconcileUnmatchedPesapalPayment: vi.fn(),
}));

vi.mock("@/modules/payments/index.js", () => ({ settlePesapalPayment: mocks.settlePesapalPayment }));
vi.mock("@/lib/pesapalVoteSettlement", () => ({ settlePesapalVote: mocks.settlePesapalVote }));
vi.mock("@/lib/pesapalContributionSettlement", () => ({ settlePesapalContribution: mocks.settlePesapalContribution }));
vi.mock("@/modules/fundraising", () => ({ settlePesapalFundraisingDonation: mocks.settlePesapalFundraisingDonation }));
vi.mock("@/modules/service-bookings", () => ({ reconcileServiceBookingPaymentCallback: mocks.reconcileServiceBookingPaymentCallback }));
vi.mock("@/modules/stays/index.js", () => ({
  settlePesapalStayPayment: mocks.settlePesapalStayPayment,
  recordUnmatchedPesapalPayment: mocks.recordUnmatchedPesapalPayment,
  reconcileUnmatchedPesapalPayment: mocks.reconcileUnmatchedPesapalPayment,
}));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ error: vi.fn() }) } }));

import { GET } from "@/app/api/pesapal/callback/route.js";

const callbackRequest = (query = "") => new Request(`https://example.test/api/pesapal/callback?OrderTrackingId=tracking-1${query}`);

describe("Pesapal callback return routing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.settlePesapalPayment.mockResolvedValue({ settled: false, reason: "Order not found" });
    mocks.reconcileServiceBookingPaymentCallback.mockResolvedValue(null);
    mocks.settlePesapalVote.mockResolvedValue({ settled: false, reason: "Vote not found" });
    mocks.settlePesapalContribution.mockResolvedValue({ settled: false });
    mocks.settlePesapalFundraisingDonation.mockResolvedValue({ handled: false, settled: false, reason: "DONATION_NOT_FOUND" });
    mocks.settlePesapalStayPayment.mockResolvedValue(null);
    mocks.reconcileUnmatchedPesapalPayment.mockResolvedValue({ matched: false });
  });

  it("returns completed votes to the voting page", async () => {
    mocks.settlePesapalVote.mockResolvedValue({ settled: true, voteId: "vote-1" });

    const response = await GET(callbackRequest());

    expect(response.headers.get("location")).toBe("https://example.test/votes?payment=success");
  });

  it("returns service bookings to the bookings page", async () => {
    mocks.reconcileServiceBookingPaymentCallback.mockResolvedValue({ settled: true, bookingId: "booking-1" });

    const response = await GET(callbackRequest());

    expect(response.headers.get("location")).toBe("https://example.test/services/bookings?payment=success");
  });

  it("returns ticket purchases to access and marketplace purchases to orders", async () => {
    mocks.settlePesapalPayment.mockResolvedValueOnce({ settled: true, ticketPurchase: true });
    const ticketResponse = await GET(callbackRequest());
    expect(ticketResponse.headers.get("location")).toBe("https://example.test/access?payment=success");

    mocks.settlePesapalPayment.mockResolvedValueOnce({ settled: true, ticketPurchase: false });
    const orderResponse = await GET(callbackRequest());
    expect(orderResponse.headers.get("location")).toBe("https://example.test/orders?payment=success");
  });

  it("returns study material payments to their contribution page", async () => {
    mocks.settlePesapalContribution.mockResolvedValue({ settled: true });

    const response = await GET(callbackRequest("&contributionId=study-1"));

    expect(response.headers.get("location")).toBe("https://example.test/study/contribution-study-1?payment=success");
  });

  it("dispatches fundraising IPNs using the stored merchant reference", async () => {
    mocks.settlePesapalFundraisingDonation.mockResolvedValue({ handled: true, settled: true, donationId: "donation-1" });

    const response = await GET(callbackRequest("&OrderMerchantReference=FUND-donation-1-merchant"));

    expect(mocks.settlePesapalFundraisingDonation).toHaveBeenCalledWith({
      trackingId: "tracking-1",
      merchantReference: "FUND-donation-1-merchant",
      ipAddress: "unknown",
    });
    expect(mocks.settlePesapalPayment).not.toHaveBeenCalled();
    expect(response.headers.get("location")).toBe("https://example.test/?fundraising=payment-success");
  });
});