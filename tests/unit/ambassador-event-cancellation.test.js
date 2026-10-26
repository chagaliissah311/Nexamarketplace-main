import { beforeEach, describe, expect, it, vi } from "vitest";

const { prisma, adjustCommission, recordRefundDebit, reverseCommissions, toMinorUnits } = vi.hoisted(() => ({
  prisma: { $transaction: vi.fn() },
  adjustCommission: vi.fn(),
  recordRefundDebit: vi.fn(),
  reverseCommissions: vi.fn(),
  toMinorUnits: (value) => {
    const [major, minor = ""] = String(value).split(".");
    return BigInt(major) * 100n + BigInt(minor.padEnd(2, "0").slice(0, 2));
  },
}));

vi.mock("@/lib/prisma", () => ({ default: prisma }));
vi.mock("@/modules/earnings", () => ({ recordRefundDebit }));
vi.mock("@/modules/ambassadors/index.js", () => ({
  adjustCommissionForRefund: adjustCommission,
  reverseEventCommissions: reverseCommissions,
  toMinorUnits,
}));

import { cancelOrganizerEventRecord } from "@/modules/entertainment/entertainment.repository.js";

describe("organizer event cancellation", () => {
  let tx;
  let paidOrder;

  beforeEach(() => {
    vi.resetAllMocks();
    paidOrder = {
      id: "order-1",
      userId: "buyer-1",
      total: "100.00",
      isPaid: true,
      status: "CONFIRMED",
      orderItems: [{ productId: "product-1", quantity: 2 }],
      tickets: [],
      refunds: [{ id: "refund-partial", amount: "25.00", status: "PENDING" }],
    };
    tx = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      event: {
        findFirst: vi.fn().mockResolvedValue({ id: "event-1", productId: "product-1", status: "PUBLISHED" }),
        update: vi.fn().mockResolvedValue({}),
      },
      product: { update: vi.fn().mockResolvedValue({}), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      order: {
        findMany: vi.fn().mockResolvedValue([paidOrder]),
        update: vi.fn().mockResolvedValue({}),
      },
      refund: {
        create: vi.fn().mockResolvedValue({ id: "refund-remainder", amount: "75.00", status: "PENDING" }),
      },
      eventTicketTier: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      ticket: { update: vi.fn().mockResolvedValue({}) },
      eventAuditLog: { create: vi.fn().mockResolvedValue({}) },
    };
    prisma.$transaction.mockImplementation((callback) => callback(tx));
    reverseCommissions.mockResolvedValue(1);
  });

  it("tops up partial refunds so paid buyers receive a full pending refund", async () => {
    const result = await cancelOrganizerEventRecord("event-1", "store-1", "organizer-1", "Cancelled event");

    expect(tx.refund.create).toHaveBeenCalledWith({
      data: {
        orderId: "order-1",
        userId: "buyer-1",
        amount: "75.00",
        reason: "Cancelled event",
        status: "PENDING",
      },
    });
    expect(recordRefundDebit).toHaveBeenCalledTimes(2);
    expect(adjustCommission).toHaveBeenCalledTimes(2);
    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: "order-1" },
      data: { status: "CANCELLED", paymentExpiresAt: null },
    });
    expect(result).toMatchObject({ paidOrders: 1, pendingRefunds: 1, reversedCommissions: 1 });
  });
});
