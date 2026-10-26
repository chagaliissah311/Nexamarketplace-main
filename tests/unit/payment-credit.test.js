import { beforeEach, describe, expect, it, vi } from "vitest";

const { db, provider, commission } = vi.hoisted(() => ({
  db: { order: { findMany: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn(), update: vi.fn() }, vendorBalance: { upsert: vi.fn() }, sellerLedgerEntry: { createMany: vi.fn() }, $transaction: vi.fn() },
  provider: vi.fn(),
  commission: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ default: db }));
vi.mock("@/lib/pesapal", () => ({ getPesapalTransactionStatus: provider }));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ error: vi.fn(), warn: vi.fn() }) } }));
vi.mock("@/modules/catalog/index.js", () => ({ classifyListing: vi.fn(), LISTING_KIND: { EVENT: "EVENT" } }));
vi.mock("@/modules/orders/index.js", () => ({ paidOrderStatus: () => "CONFIRMED" }));
vi.mock("@/modules/ambassadors/index.js", () => ({
  createLatePaymentRefundRequest: vi.fn(),
  createTicketCommissionsForPaidOrders: commission,
  isCancelledTicketOrder: () => false,
  lockTicketOrderEvents: async () => new Map(),
}));

import { settlePesapalPayment } from "../../modules/payments/pesapal-settlement.service.js";
import { settleVerifiedMpesaOrder, settleVerifiedPayHeroOrders } from "../../modules/payments/payments.repository.js";

describe("vendor payment credits", () => {
  let order;
  let balance;
  beforeEach(() => {
    vi.resetAllMocks();
    order = { id: "order-1", total: 500, isPaid: false, store: { userId: "vendor-1" }, orderItems: [] };
    balance = 0;
    provider.mockResolvedValue({ status_code: 1, amount: 500 });
    commission.mockResolvedValue(1);
    db.$transaction.mockImplementation(work => work(db));
    db.order.findMany.mockImplementation(async () => [{ ...order }]);
    db.order.findUnique.mockImplementation(async () => ({ ...order }));
    db.order.findFirst.mockImplementation(async () => order.isPaid ? null : { ...order });
    db.order.updateMany.mockImplementation(async () => {
      if (order.isPaid) return { count: 0 };
      order.isPaid = true;
      return { count: 1 };
    });
    db.vendorBalance.upsert.mockImplementation(async ({ create }) => { balance += create.balance; });
  });

  it("credits a 500 Pesapal order only once across repeated confirmations", async () => {
    await settlePesapalPayment("tracking-1");
    await settlePesapalPayment("tracking-1");
    expect(balance).toBe(500);
    expect(db.vendorBalance.upsert).toHaveBeenCalledTimes(1);
  });

  it("credits only the winner of simultaneous Pesapal confirmations", async () => {
    await Promise.all([settlePesapalPayment("tracking-1"), settlePesapalPayment("tracking-1")]);
    expect(balance).toBe(500);
  });

  it("does not credit again when fulfillment fails and payment is retried", async () => {
    db.order.update.mockRejectedValueOnce(new Error("fulfillment failed"));
    await settlePesapalPayment("tracking-1");
    await settlePesapalPayment("tracking-1");
    expect(balance).toBe(500);
  });

  it("credits only the winner of simultaneous M-Pesa reconciliation", async () => {
    await Promise.all([settleVerifiedMpesaOrder(order.id, {}), settleVerifiedMpesaOrder(order.id, {})]);
    expect(balance).toBe(500);
    expect(db.order.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: order.id, isPaid: false, mpesaCallbackProcessedAt: null },
    }));
  });

  it("creates commission only once when a PayHero callback is repeated", async () => {
    order = {
      ...order,
      payheroReference: "payhero-reference",
      payheroMerchantReference: "merchant-reference",
      payheroCallbackProcessedAt: null,
      refunds: [],
    };

    await settleVerifiedPayHeroOrders(["payhero-reference"], 500, "receipt-1", "254700000000");
    await settleVerifiedPayHeroOrders(["payhero-reference"], 500, "receipt-1", "254700000000");

    expect(balance).toBe(500);
    expect(commission).toHaveBeenCalledTimes(1);
  });
});
