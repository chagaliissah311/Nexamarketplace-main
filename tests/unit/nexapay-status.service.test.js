import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  orderFindMany: vi.fn(),
  stayAttemptFindUnique: vi.fn(),
  servicePaymentFindUnique: vi.fn(),
  contributionOrderFindFirst: vi.fn(),
  voteFindUnique: vi.fn(),
  donationFindFirst: vi.fn(),
  getStatus: vi.fn(),
  settleWebhook: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    order: { findMany: mocks.orderFindMany },
    stayPaymentAttempt: { findUnique: mocks.stayAttemptFindUnique },
    serviceBookingPayment: { findUnique: mocks.servicePaymentFindUnique },
    contributionOrder: { findFirst: mocks.contributionOrderFindFirst },
    vote: { findUnique: mocks.voteFindUnique },
    donation: { findFirst: mocks.donationFindFirst },
  },
}));
vi.mock("@/lib/nexaPay", () => ({
  getNexaPayPaymentStatus: mocks.getStatus,
}));
vi.mock("@/modules/payments/nexapay-settlement.service.js", () => ({
  settleNexaPayOrderWebhook: mocks.settleWebhook,
}));

import { reconcileNexaPayPaymentStatus } from "@/modules/payments";
import { hashGuestTicketAccessToken } from "@/modules/orders";

describe("Nexus Pay status reconciliation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.orderFindMany.mockResolvedValue([]);
    mocks.stayAttemptFindUnique.mockResolvedValue(null);
    mocks.servicePaymentFindUnique.mockResolvedValue(null);
    mocks.contributionOrderFindFirst.mockResolvedValue(null);
    mocks.voteFindUnique.mockResolvedValue(null);
    mocks.donationFindFirst.mockResolvedValue(null);
    mocks.getStatus.mockResolvedValue({ status: "pending" });
    mocks.settleWebhook.mockResolvedValue({ handled: true, settled: true });
  });

  it("checks ownership before calling Nexus Pay", async () => {
    mocks.orderFindMany.mockResolvedValue([{
      id: "order-1",
      userId: "another-user",
      guestCheckoutId: null,
      nexaPayReference: "NEXA-order-1",
      guestCheckout: null,
    }]);

    await expect(reconcileNexaPayPaymentStatus({
      checkoutRequestId: "checkout-1",
      userId: "user-1",
    })).rejects.toMatchObject({ status: 404 });
    expect(mocks.getStatus).not.toHaveBeenCalled();
  });

  it("returns pending status without changing payment records", async () => {
    mocks.orderFindMany.mockResolvedValue([{
      id: "order-1",
      userId: "user-1",
      guestCheckoutId: null,
      nexaPayReference: "NEXA-order-1",
      guestCheckout: null,
    }]);

    await expect(reconcileNexaPayPaymentStatus({
      checkoutRequestId: "checkout-1",
      userId: "user-1",
    })).resolves.toEqual({ status: "pending", settled: false });
    expect(mocks.settleWebhook).not.toHaveBeenCalled();
  });

  it("allows guest ticket status checks only with the matching active access token", async () => {
    const guestAccessToken = "a".repeat(43);
    mocks.orderFindMany.mockResolvedValue([{
      id: "guest-order-1",
      userId: null,
      guestCheckoutId: "guest-checkout-1",
      nexaPayReference: "NEXA-guest-order-1",
      guestCheckout: {
        tokenHash: hashGuestTicketAccessToken(guestAccessToken),
        expiresAt: new Date(Date.now() + 60_000),
      },
    }]);

    await expect(reconcileNexaPayPaymentStatus({
      checkoutRequestId: "checkout-1",
      guestAccessToken,
    })).resolves.toMatchObject({ status: "pending" });
    expect(mocks.getStatus).toHaveBeenCalledWith("checkout-1");
  });

  it("settles completed payments using the locally stored account reference", async () => {
    mocks.orderFindMany.mockResolvedValue([{
      id: "order-1",
      userId: "user-1",
      guestCheckoutId: null,
      nexaPayReference: "NEXA-order-1",
      guestCheckout: null,
    }]);
    mocks.getStatus.mockResolvedValue({
      status: "completed",
      checkoutRequestId: "checkout-1",
      amount: 125,
      mpesaReceiptNumber: "QWE123",
    });

    await expect(reconcileNexaPayPaymentStatus({
      checkoutRequestId: "checkout-1",
      userId: "user-1",
    })).resolves.toMatchObject({ status: "completed", settled: true });
    expect(mocks.settleWebhook).toHaveBeenCalledWith({
      event: "payment.completed",
      data: expect.objectContaining({
        accountReference: "NEXA-order-1",
        checkoutRequestId: "checkout-1",
        mpesaReceiptNumber: "QWE123",
      }),
    });
  });

  it("routes cancellation to the failure settlement path", async () => {
    mocks.voteFindUnique.mockResolvedValue({ id: "vote-1", userId: "user-1" });
    mocks.getStatus.mockResolvedValue({ status: "cancelled" });

    await reconcileNexaPayPaymentStatus({ checkoutRequestId: "checkout-1", userId: "user-1" });

    expect(mocks.settleWebhook).toHaveBeenCalledWith({
      event: "payment.failed",
      data: expect.objectContaining({
        accountReference: "VOTE-vote-1",
        status: "failed",
      }),
    });
  });

  it("rejects a provider response that names a different checkout", async () => {
    mocks.contributionOrderFindFirst.mockResolvedValue({ id: "contribution-order-1", userId: "user-1" });
    mocks.getStatus.mockResolvedValue({ status: "completed", checkoutRequestId: "different-checkout" });

    await expect(reconcileNexaPayPaymentStatus({
      checkoutRequestId: "checkout-1",
      userId: "user-1",
    })).rejects.toMatchObject({ status: 502 });
    expect(mocks.settleWebhook).not.toHaveBeenCalled();
  });
});
