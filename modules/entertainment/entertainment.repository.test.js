import { beforeEach, describe, expect, it, vi } from "vitest";

const { prisma, adjustCommission, recordRefundDebit, reverseCommissions, toMinorUnits } = vi.hoisted(() => ({
  prisma: { $transaction: vi.fn(), event: { findMany: vi.fn(), findFirst: vi.fn() } },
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

import { cancelOrganizerEventRecord, deleteOrganizerEventRecord, findPublishedEventBySlug, findPublishedEvents } from "./entertainment.repository.js";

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
        delete: vi.fn().mockResolvedValue({}),
      },
      product: { update: vi.fn().mockResolvedValue({}), updateMany: vi.fn().mockResolvedValue({ count: 1 }), delete: vi.fn().mockResolvedValue({}) },
      order: {
        findMany: vi.fn().mockResolvedValue([paidOrder]),
        update: vi.fn().mockResolvedValue({}),
      },
      refund: {
        create: vi.fn().mockResolvedValue({ id: "refund-remainder", amount: "75.00", status: "PENDING" }),
      },
      eventTicketTier: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      ticket: { update: vi.fn().mockResolvedValue({}), count: vi.fn().mockResolvedValue(0) },
      orderItem: { count: vi.fn().mockResolvedValue(0) },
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

  it("archives events with ticket or order activity without deleting sales records", async () => {
    tx.ticket.count.mockResolvedValue(3);
    tx.orderItem.count.mockResolvedValue(2);

    const result = await deleteOrganizerEventRecord("event-1", "store-1", "product-1", "organizer-1");

    expect(result).toEqual({ id: "event-1", archived: true });
    expect(tx.event.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "event-1", storeId: "store-1" },
      data: { archivedAt: expect.any(Date), ticketingEnabled: false },
    }));
    expect(tx.product.update).toHaveBeenCalledWith({ where: { id: "product-1", storeId: "store-1" }, data: { isAvailable: false } });
    expect(tx.eventAuditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ eventId: "event-1", actorId: "organizer-1", action: "EVENT_ARCHIVED" }),
    }));
    expect(tx.event.delete).not.toHaveBeenCalled();
    expect(tx.product.delete).not.toHaveBeenCalled();
  });

  it("still hard-deletes events with no ticket or order activity", async () => {
    const result = await deleteOrganizerEventRecord("event-1", "store-1", "product-1", "organizer-1");

    expect(result).toEqual({ id: "event-1", archived: false });
    expect(tx.event.delete).toHaveBeenCalledWith({ where: { id: "event-1", storeId: "store-1" } });
    expect(tx.product.delete).toHaveBeenCalledWith({ where: { id: "product-1", storeId: "store-1" } });
    expect(tx.event.update).not.toHaveBeenCalled();
  });

  it("excludes archived events from public event queries", async () => {
    await findPublishedEvents("PUBLISHED", 20);
    await findPublishedEventBySlug("test-event");

    expect(prisma.event.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: "PUBLISHED", archivedAt: null }),
    }));
    expect(prisma.event.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ slug: "test-event", status: "PUBLISHED", archivedAt: null }),
    }));
  });
});
