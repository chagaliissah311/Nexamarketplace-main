import { beforeEach, describe, expect, it, vi } from "vitest";

const { prisma, adjustCommissionForRefund, lockTicketOrderEvents, recordRefundDebit, compensateFailedRefund } = vi.hoisted(() => ({
  prisma: { $transaction: vi.fn(), order: { findMany: vi.fn() }, refund: { findMany: vi.fn(), count: vi.fn(), findUnique: vi.fn() } },
  adjustCommissionForRefund: vi.fn(),
  lockTicketOrderEvents: vi.fn(),
  recordRefundDebit: vi.fn(),
  compensateFailedRefund: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ default: prisma }));
vi.mock("@/modules/ambassadors/index.js", () => ({
  adjustCommissionForRefund,
  lockTicketOrderEvents,
  toMinorUnits: (value) => {
    const [whole, fraction = ""] = String(value).split(".");
    return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0").slice(0, 2));
  },
  compensateFailedRefund,
}));
vi.mock("@/modules/earnings", () => ({ recordRefundDebit }));

import { createTicketRefund, transitionOrderRefund } from "@/modules/refunds/index.js";

function fixtureOrder(overrides = {}) {
  const productEvent = { id: "event-1", status: "PUBLISHED" };
  const tickets = [
    { id: "ticket-1", eventId: "event-1", tierId: "tier-1", status: "ACTIVE", price: "8.00", createdAt: new Date("2026-10-01T00:00:00Z") },
    { id: "ticket-2", eventId: "event-1", tierId: "tier-1", status: "ACTIVE", price: "2.00", createdAt: new Date("2026-10-02T00:00:00Z") },
  ];
  return {
    id: "order-1",
    userId: "buyer-1",
    total: "10.01",
    status: "CONFIRMED",
    isPaid: true,
    tickets,
    refunds: [],
    store: { userId: "seller-1" },
    orderItems: [{ productId: "product-1", quantity: 2, product: { event: productEvent } }],
    ...overrides,
  };
}

function transactionMock(order) {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([]),
    order: { findUnique: vi.fn().mockResolvedValue(order), update: vi.fn().mockResolvedValue({}) },
    refund: { create: vi.fn(({ data }) => Promise.resolve({ id: "refund-1", ...data })), findUnique: vi.fn(), update: vi.fn() },
    ticket: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    eventTicketTier: {
      findUnique: vi.fn().mockResolvedValue({ id: "tier-1", soldCount: 8, capacity: 10 }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    product: {
      findUnique: vi.fn().mockResolvedValue({ id: "product-1", ticketsSold: 8, maxCapacity: 10 }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    orderBundle: { update: vi.fn().mockResolvedValue({}), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    auditLog: { create: vi.fn().mockResolvedValue({}) },
  };
  return tx;
}

describe("event ticket order refunds", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    lockTicketOrderEvents.mockResolvedValue(new Map());
    recordRefundDebit.mockResolvedValue(undefined);
    adjustCommissionForRefund.mockResolvedValue(undefined);
    compensateFailedRefund.mockResolvedValue(undefined);
  });

  it("refunds the allocated paid amount for selected tickets and voids their inventory", async () => {
    const order = fixtureOrder();
    const tx = transactionMock(order);
    tx.order.findUnique
      .mockResolvedValueOnce(order)
      .mockResolvedValueOnce(order);
    prisma.$transaction.mockImplementation((callback) => callback(tx));

    const result = await createTicketRefund({
      orderId: "order-1",
      ticketIds: ["ticket-1"],
      reason: "Buyer cannot attend",
      actorId: "admin-1",
    });

    expect(result.amount).toBe("8.01");
    expect(result.ticketIds).toEqual(["ticket-1"]);
    expect(tx.ticket.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["ticket-1"] }, status: "ACTIVE" },
      data: { status: "CANCELLED" },
    });
    expect(tx.eventTicketTier.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "tier-1", soldCount: { gte: 1 } },
    }));
    expect(tx.product.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "product-1", ticketsSold: { gte: 1 } },
    }));
    expect(recordRefundDebit).toHaveBeenCalledWith(tx, result, { requireEarning: true });
    expect(adjustCommissionForRefund).toHaveBeenCalledWith(tx, expect.objectContaining({
      order,
      refund: result,
      actorId: "admin-1",
    }));
    expect(tx.order.update).not.toHaveBeenCalled();
  });

  it("refunds one bundle at its canonical amount and voids all five passes", async () => {
    const bundleGroupId = "00000000-0000-4000-8000-000000000010";
    const order = fixtureOrder({
      total: "40.00",
      tickets: Array.from({ length: 5 }, (_, index) => ({
        id: `bundle-ticket-${index + 1}`,
        eventId: "event-1",
        tierId: "tier-1",
        bundleGroupId,
        bundleIndex: index + 1,
        isBundleFreePass: index === 4,
        status: "ACTIVE",
        price: index === 4 ? "0.00" : "10.00",
        createdAt: new Date(`2026-10-0${index + 1}T00:00:00Z`),
      })),
      orderItems: [{
        productId: "product-1",
        quantity: 1,
        bundles: [{ id: "order-bundle-1", bundleGroupId, paidAmountCents: 4000, status: "ISSUED" }],
        product: { event: { id: "event-1", status: "PUBLISHED" } },
      }],
    });
    const tx = transactionMock(order);
    tx.order.findUnique.mockResolvedValueOnce(order).mockResolvedValueOnce(order);
    tx.ticket.updateMany.mockResolvedValue({ count: 5 });
    prisma.$transaction.mockImplementation((callback) => callback(tx));

    const result = await createTicketRefund({
      orderId: "order-1",
      bundleGroupId,
      reason: "Group cannot attend",
      actorId: "admin-1",
    });

    expect(result.amount).toBe("40.00");
    expect(result.bundleGroupId).toBe(bundleGroupId);
    expect(result.ticketIds).toEqual([]);
    expect(tx.ticket.updateMany).toHaveBeenCalledWith({
      where: { id: { in: order.tickets.map((ticket) => ticket.id) }, status: "ACTIVE" },
      data: { status: "CANCELLED" },
    });
    expect(tx.eventTicketTier.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "tier-1", soldCount: { gte: 5 } },
    }));
    expect(tx.product.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "product-1", ticketsSold: { gte: 5 } },
    }));
    expect(tx.orderBundle.update).toHaveBeenCalledWith({ where: { id: "order-bundle-1" }, data: { status: "REFUND_PENDING" } });
  });

  it("rejects a partial ticket-ID refund for a bundle before voiding anything", async () => {
    const bundleGroupId = "00000000-0000-4000-8000-000000000011";
    const order = fixtureOrder({
      tickets: [{ id: "bundle-ticket-1", eventId: "event-1", tierId: "tier-1", bundleGroupId, status: "ACTIVE", price: "10.00", createdAt: new Date() }],
      orderItems: [{ productId: "product-1", quantity: 1, bundles: [{ id: "order-bundle-1", bundleGroupId, paidAmountCents: 4000, status: "ISSUED" }], product: { event: { id: "event-1", status: "PUBLISHED" } } }],
    });
    const tx = transactionMock(order);
    tx.order.findUnique.mockResolvedValueOnce(order).mockResolvedValueOnce(order);
    prisma.$transaction.mockImplementation((callback) => callback(tx));

    await expect(createTicketRefund({
      orderId: "order-1",
      ticketIds: ["bundle-ticket-1"],
      reason: "Partial bundle refund",
      actorId: "admin-1",
    })).rejects.toThrow("GROUP_BUNDLE_REFUND_REQUIRES_BUNDLE_ID");

    expect(tx.refund.create).not.toHaveBeenCalled();
    expect(tx.ticket.updateMany).not.toHaveBeenCalled();
  });

  it("rejects overlap with a pending refund before issuing another debit", async () => {
    const order = fixtureOrder({
      refunds: [{ id: "existing", status: "PROCESSING", ticketIds: ["ticket-1"], amount: "5.01" }],
    });
    const tx = transactionMock(order);
    tx.order.findUnique.mockResolvedValueOnce(order).mockResolvedValueOnce(order);
    prisma.$transaction.mockImplementation((callback) => callback(tx));

    await expect(createTicketRefund({
      orderId: "order-1",
      ticketIds: ["ticket-1"],
      reason: "Duplicate request",
      actorId: "admin-1",
    })).rejects.toThrow("TICKET_REFUND_ALREADY_PENDING");

    expect(tx.refund.create).not.toHaveBeenCalled();
    expect(recordRefundDebit).not.toHaveBeenCalled();
  });

  it("compensates a failed manual refund and permits retry from processing", async () => {
    const order = fixtureOrder({
      refunds: [{ id: "refund-1", orderId: "order-1", status: "PROCESSING", amount: "5.01", ticketIds: ["ticket-1"] }],
    });
    const tx = transactionMock(order);
    tx.order.findUnique
      .mockResolvedValueOnce(order)
      .mockResolvedValueOnce(order);
    tx.refund.findUnique.mockResolvedValue({ id: "refund-1", orderId: "order-1", status: "PROCESSING", amount: "5.01", ticketIds: ["ticket-1"] });
    tx.refund.update.mockResolvedValue({ id: "refund-1", status: "FAILED" });
    prisma.refund.findUnique.mockResolvedValue({ orderId: "order-1" });
    prisma.$transaction.mockImplementation((callback) => callback(tx));

    await transitionOrderRefund({
      refundId: "refund-1",
      action: "failed",
      reason: "Provider rejected payment",
      actorId: "admin-1",
    });

    expect(compensateFailedRefund).toHaveBeenCalledWith(tx, expect.objectContaining({
      refund: expect.objectContaining({ id: "refund-1" }),
      order,
      actorId: "admin-1",
      reason: "Provider rejected payment",
    }));
    expect(tx.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: "REFUND_FAILED" }),
    }));
  });

  it("reactivates ticket inventory after failure when the event and capacity allow it", async () => {
    const order = fixtureOrder({
      status: "CANCELLED",
      orderItems: [{
        productId: "product-1",
        quantity: 2,
        product: { event: { id: "event-1", status: "PUBLISHED", ticketingEnabled: true, startsAt: new Date("2030-01-01") } },
      }],
      tickets: [
        { id: "ticket-1", eventId: "event-1", tierId: "tier-1", status: "CANCELLED", price: "8.00", createdAt: new Date("2026-10-01T00:00:00Z") },
        { id: "ticket-2", eventId: "event-1", tierId: "tier-1", status: "CANCELLED", price: "2.00", createdAt: new Date("2026-10-02T00:00:00Z") },
      ],
      refunds: [{ id: "refund-1", orderId: "order-1", status: "PROCESSING", amount: "10.01", ticketIds: ["ticket-1", "ticket-2"] }],
    });
    const tx = transactionMock(order);
    tx.order.findUnique.mockResolvedValueOnce(order).mockResolvedValueOnce(order);
    tx.refund.findUnique.mockResolvedValue({ id: "refund-1", orderId: "order-1", status: "PROCESSING", amount: "10.01", ticketIds: ["ticket-1", "ticket-2"] });
    tx.refund.update.mockResolvedValue({ id: "refund-1", status: "FAILED" });
    tx.ticket.updateMany.mockResolvedValue({ count: 2 });
    prisma.refund.findUnique.mockResolvedValue({ orderId: "order-1" });
    prisma.$transaction.mockImplementation((callback) => callback(tx));

    const result = await transitionOrderRefund({
      refundId: "refund-1",
      action: "failed",
      reason: "Provider rejected payment",
      actorId: "admin-1",
      now: new Date("2026-10-03T00:00:00Z"),
    });

    expect(result.ticketsReactivated).toBe(2);
    expect(tx.product.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: { ticketsSold: { increment: 2 } },
    }));
    expect(tx.eventTicketTier.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: { soldCount: { increment: 2 } },
    }));
    expect(tx.ticket.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["ticket-1", "ticket-2"] }, orderId: "order-1", status: "CANCELLED" },
      data: { status: "ACTIVE" },
    });
    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: "order-1" },
      data: { status: "CONFIRMED" },
    });
  });

  it("keeps tickets void when the event is cancelled", async () => {
    const order = fixtureOrder({
      orderItems: [{
        productId: "product-1",
        quantity: 1,
        product: { event: { id: "event-1", status: "CANCELLED", ticketingEnabled: false, startsAt: new Date("2030-01-01") } },
      }],
      tickets: [{ id: "ticket-1", eventId: "event-1", tierId: "tier-1", status: "CANCELLED", price: "10.01" }],
      refunds: [{ id: "refund-1", status: "PROCESSING", amount: "10.01", ticketIds: ["ticket-1"] }],
    });
    const tx = transactionMock(order);
    tx.order.findUnique.mockResolvedValueOnce(order).mockResolvedValueOnce(order);
    tx.refund.findUnique.mockResolvedValue({ id: "refund-1", orderId: "order-1", status: "PROCESSING", amount: "10.01", ticketIds: ["ticket-1"] });
    tx.refund.update.mockResolvedValue({ id: "refund-1", status: "FAILED" });
    prisma.refund.findUnique.mockResolvedValue({ orderId: "order-1" });
    prisma.$transaction.mockImplementation((callback) => callback(tx));

    const result = await transitionOrderRefund({
      refundId: "refund-1",
      action: "failed",
      reason: "Provider rejected payment",
      actorId: "admin-1",
    });

    expect(result.ticketsReactivated).toBe(0);
    expect(tx.ticket.updateMany).not.toHaveBeenCalled();
    expect(tx.product.findUnique).not.toHaveBeenCalled();
  });

});
