import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  failOrders: vi.fn(),
  findOrders: vi.fn(),
  settleOrder: vi.fn(),
  queueFulfillment: vi.fn(),
  settleContribution: vi.fn(),
  handleVoteFailure: vi.fn(),
  handleVoteSuccess: vi.fn(),
  settleDonation: vi.fn(),
  failServicePayment: vi.fn(),
  settleServicePayment: vi.fn(),
  settleStayPayment: vi.fn(),
}));

vi.mock("@/modules/payments/payments.repository.js", () => ({
  failNexaPayOrdersByReferences: mocks.failOrders,
  findNexaPayOrdersByReferences: mocks.findOrders,
  settleVerifiedMpesaOrder: mocks.settleOrder,
}));
vi.mock("@/modules/orders", () => ({ queueOrderFulfillment: mocks.queueFulfillment }));
vi.mock("@/lib/mpesaContributionSettlement", () => ({ settleMpesaContribution: mocks.settleContribution }));
vi.mock("@/modules/voting", () => ({
  handleVotePaymentFailure: mocks.handleVoteFailure,
  handleVotePaymentSuccess: mocks.handleVoteSuccess,
}));
vi.mock("@/modules/fundraising", () => ({ settleNexaPayFundraisingDonation: mocks.settleDonation }));
vi.mock("@/modules/service-bookings", () => ({
  failServiceBookingPaymentCallback: mocks.failServicePayment,
  settleServiceBookingPaymentCallback: mocks.settleServicePayment,
}));
vi.mock("@/modules/stays", () => ({ settleMpesaStayPayment: mocks.settleStayPayment }));

import { settleNexaPayOrderWebhook } from "@/modules/payments/nexapay-settlement.service.js";

const order = { id: "order-1", total: 250, checkoutRequestId: "checkout-1" };
const successEvent = {
  event: "payment.completed",
  data: {
    checkoutRequestId: "checkout-1",
    accountReference: "NEXA-order-1",
    status: "completed",
    amount: 250,
    mpesaReceiptNumber: "RCP123",
    phoneNumber: "254712345678",
  },
};

describe("Nexus Pay order settlement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findOrders.mockResolvedValue([order]);
    mocks.settleOrder.mockResolvedValue({ order: { id: order.id, isPaid: true } });
    mocks.queueFulfillment.mockResolvedValue(undefined);
  });

  it("settles only orders matching both the provider reference and checkout request ID", async () => {
    const result = await settleNexaPayOrderWebhook(successEvent);

    expect(mocks.findOrders).toHaveBeenCalledWith({
      accountReference: "NEXA-order-1",
      checkoutRequestId: "checkout-1",
    });
    expect(mocks.settleOrder).toHaveBeenCalledWith(order.id, {
      paymentMethod: "NEXAPAY",
      nexaPayReference: "NEXA-order-1",
      checkoutRequestId: "checkout-1",
      receipt: "RCP123",
      phone: "254712345678",
    });
    expect(mocks.queueFulfillment).toHaveBeenCalledWith([order.id]);
    expect(result).toMatchObject({ handled: true, settled: true });
  });

  it("does not settle when the payment amount does not match", async () => {
    const result = await settleNexaPayOrderWebhook({
      ...successEvent,
      data: { ...successEvent.data, amount: 249 },
    });

    expect(result.amountMismatch).toBe(true);
    expect(mocks.settleOrder).not.toHaveBeenCalled();
    expect(mocks.queueFulfillment).not.toHaveBeenCalled();
  });

  it("records provider failures without crediting or fulfilling an order", async () => {
    const result = await settleNexaPayOrderWebhook({
      event: "payment.failed",
      data: { ...successEvent.data, status: "failed" },
    });

    expect(mocks.failOrders).toHaveBeenCalledWith({
      accountReference: "NEXA-order-1",
      checkoutRequestId: "checkout-1",
    });
    expect(mocks.settleOrder).not.toHaveBeenCalled();
    expect(mocks.queueFulfillment).not.toHaveBeenCalled();
    expect(result).toMatchObject({ handled: true, settled: false, status: "failed" });
  });

  it("leaves pending payments untouched", async () => {
    const result = await settleNexaPayOrderWebhook({
      event: "payment.pending",
      data: { ...successEvent.data, status: "pending" },
    });

    expect(result).toMatchObject({ handled: true, settled: false, status: "pending" });
    expect(mocks.findOrders).not.toHaveBeenCalled();
    expect(mocks.settleOrder).not.toHaveBeenCalled();
  });

  it("does not settle malformed or inconsistent callback events", async () => {
    const missingReference = await settleNexaPayOrderWebhook({
      event: "payment.completed",
      data: { ...successEvent.data, accountReference: "" },
    });
    const conflictingStatus = await settleNexaPayOrderWebhook({
      event: "payment.failed",
      data: { ...successEvent.data, status: "completed" },
    });

    expect(missingReference).toMatchObject({ handled: false, reason: "PAYMENT_REFERENCE_MISSING" });
    expect(conflictingStatus).toMatchObject({ handled: false, reason: "PAYMENT_EVENT_STATUS_MISMATCH" });
    expect(mocks.findOrders).not.toHaveBeenCalled();
  });

  it("acknowledges duplicate completion callbacks without repeating fulfillment", async () => {
    mocks.settleOrder.mockResolvedValue(null);

    const result = await settleNexaPayOrderWebhook(successEvent);

    expect(result).toMatchObject({ handled: true, settled: false, orderIds: [] });
    expect(mocks.queueFulfillment).not.toHaveBeenCalled();
  });

  it("does not apply a repeated failure callback after the failed attempt was cleared", async () => {
    const failureEvent = {
      event: "payment.failed",
      data: { ...successEvent.data, status: "failed" },
    };
    mocks.findOrders
      .mockResolvedValueOnce([order])
      .mockResolvedValueOnce([]);

    await settleNexaPayOrderWebhook(failureEvent);
    const repeated = await settleNexaPayOrderWebhook(failureEvent);

    expect(mocks.failOrders).toHaveBeenCalledTimes(1);
    expect(repeated).toMatchObject({ handled: false, reason: "PAYMENT_REFERENCE_NOT_FOUND" });
    expect(mocks.settleOrder).not.toHaveBeenCalled();
    expect(mocks.queueFulfillment).not.toHaveBeenCalled();
  });
});
