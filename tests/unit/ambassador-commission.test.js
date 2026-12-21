import { describe, expect, it, vi } from "vitest";
import {
  adjustCommissionForRefund,
  calculateCommissionAmount,
  createTicketCommissionsForPaidOrders,
  reverseEventCommissions,
  toMinorUnits,
} from "@/modules/ambassadors/index.js";
import { recordRefundDebit } from "@/modules/earnings/index.js";

function makeCommission(overrides = {}) {
  return {
    id: "commission-1",
    ambassadorId: "ambassador-1",
    eventId: "event-1",
    orderId: "order-1",
    ticketCount: 4,
    grossAmount: 10_000n,
    commissionAmount: 1_000n,
    status: "PENDING",
    adjustments: [],
    ...overrides,
  };
}

function makeAdjustmentTransaction(commission) {
  return {
    $queryRaw: vi.fn().mockResolvedValue([]),
    commission: {
      findUnique: vi.fn().mockResolvedValue(commission),
      findMany: vi.fn().mockResolvedValue([commission]),
      update: vi.fn().mockResolvedValue({}),
    },
    commissionAdjustment: {
      create: vi.fn(({ data }) => Promise.resolve(data)),
    },
    ambassadorAuditLog: { create: vi.fn().mockResolvedValue({}) },
  };
}

function makePaidOrderCommissionTransaction(overrides = {}) {
  const future = new Date("2035-01-01T00:00:00Z");
  const order = {
    id: "order-1",
    isPaid: true,
    ambassadorId: "ambassador-1",
    commissionRateSnapshot: "10.00",
    total: "100.00",
    platformFee: "0.00",
    status: "CONFIRMED",
    orderItems: [{
      quantity: 1,
      bundles: [],
      product: { event: { id: "event-1", status: "PUBLISHED", startsAt: future, endsAt: future } },
    }],
    ...overrides.order,
  };
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([]),
    event: {
      findMany: vi.fn().mockResolvedValue([{
        id: "event-1",
        status: "PUBLISHED",
        startsAt: future,
        endsAt: future,
      }]),
    },
    order: { findMany: vi.fn().mockResolvedValue(overrides.orders || [order]) },
    ambassador: {
      findMany: vi.fn().mockResolvedValue(overrides.ambassadors || [{ id: "ambassador-1", status: "ACTIVE" }]),
    },
    eventAmbassador: {
      findMany: vi.fn().mockResolvedValue(overrides.assignments || [{ ambassadorId: "ambassador-1", eventId: "event-1" }]),
    },
    commission: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
  };
  return { tx, order };
}

describe("ambassador commission ledger", () => {
  it("converts amounts to minor units and rounds commission half up", () => {
    expect(toMinorUnits("100.05")).toBe(10_005n);
    expect(calculateCommissionAmount(10_005n, "10.00")).toBe(1_001n);
    expect(calculateCommissionAmount(500n, "10.00")).toBe(50n);
  });

  it("creates a pending commission from ticket proceeds excluding platform fees", async () => {
    const future = new Date("2035-01-01T00:00:00Z");
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      event: {
        findMany: vi.fn().mockResolvedValue([{
          id: "event-1",
          status: "PUBLISHED",
          startsAt: future,
          endsAt: future,
        }]),
      },
      order: {
        findMany: vi.fn().mockResolvedValue([{
          id: "order-1",
          isPaid: true,
          ambassadorId: "ambassador-1",
          commissionRateSnapshot: "10.00",
          total: "100.05",
          platformFee: "0.05",
          status: "CONFIRMED",
          orderItems: [{
            quantity: 2,
            product: { event: { id: "event-1", status: "PUBLISHED", startsAt: future, endsAt: future } },
          }],
        }]),
      },
      ambassador: { findMany: vi.fn().mockResolvedValue([{ id: "ambassador-1", status: "ACTIVE" }]) },
      eventAmbassador: { findMany: vi.fn().mockResolvedValue([{ ambassadorId: "ambassador-1", eventId: "event-1" }]) },
      commission: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
    };

    await createTicketCommissionsForPaidOrders(tx, ["order-1"], new Date("2034-01-01T00:00:00Z"));

    expect(tx.commission.createMany).toHaveBeenCalledWith({
      data: [{
        ambassadorId: "ambassador-1",
        orderId: "order-1",
        eventId: "event-1",
        ticketCount: 2,
        grossAmount: 10_000n,
        commissionAmount: 1_000n,
        status: "PENDING",
      }],
      skipDuplicates: true,
    });

  });

  it("calculates individual-ticket commission from the discounted ticket amount after platform fees", async () => {
    const { tx } = makePaidOrderCommissionTransaction({
      order: {
        total: "90.50",
        platformFee: "0.50",
        orderItems: [{
          quantity: 2,
          bundles: [],
          product: { event: { id: "event-1", status: "PUBLISHED" } },
        }],
      },
    });

    await createTicketCommissionsForPaidOrders(tx, ["order-1"]);

    expect(tx.commission.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({
        ticketCount: 2,
        grossAmount: 9_000n,
        commissionAmount: 900n,
      })],
      skipDuplicates: true,
    });
  });

  it("calculates group-bundle commission once from paid bundle amounts, excluding free passes", async () => {
    const { tx } = makePaidOrderCommissionTransaction({
      order: {
        total: "80.00",
        orderItems: [{
          quantity: 2,
          bundles: [
            { paidAmountCents: 4_000n, status: "PAID" },
            { paidAmountCents: 4_000n, status: "PAID" },
          ],
          product: { event: { id: "event-1", status: "PUBLISHED" } },
        }],
      },
    });

    await createTicketCommissionsForPaidOrders(tx, ["order-1"]);

    expect(tx.commission.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({
        ticketCount: 8,
        grossAmount: 8_000n,
        commissionAmount: 800n,
      })],
      skipDuplicates: true,
    });
  });

  it("does not create commission without ambassador attribution", async () => {
    const { tx } = makePaidOrderCommissionTransaction({ orders: [] });

    await expect(createTicketCommissionsForPaidOrders(tx, ["order-1"])).resolves.toBe(0);

    expect(tx.order.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ ambassadorId: { not: null } }),
    }));
    expect(tx.commission.createMany).not.toHaveBeenCalled();
  });

  it("filters unpaid, failed, cancelled, refunded, review, and expired orders", async () => {
    const { tx } = makePaidOrderCommissionTransaction({ orders: [] });

    await expect(createTicketCommissionsForPaidOrders(tx, ["order-1"])).resolves.toBe(0);

    expect(tx.order.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        isPaid: true,
        status: { notIn: ["CANCELLED", "REFUNDED", "REQUIRES_REVIEW", "EXPIRED"] },
      }),
    }));
    expect(tx.commission.createMany).not.toHaveBeenCalled();
  });

  it("remains idempotent when a paid-order callback is delivered more than once", async () => {
    const { tx } = makePaidOrderCommissionTransaction();
    tx.commission.createMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });

    await expect(createTicketCommissionsForPaidOrders(tx, ["order-1"])).resolves.toBe(1);
    await expect(createTicketCommissionsForPaidOrders(tx, ["order-1"])).resolves.toBe(0);

    expect(tx.commission.createMany).toHaveBeenCalledTimes(2);
    expect(tx.commission.createMany).toHaveBeenNthCalledWith(2, {
      data: [expect.any(Object)],
      skipDuplicates: true,
    });
  });

  it("does not create a commission if the ambassador or event assignment was suspended before payment", async () => {
    const future = new Date("2035-01-01T00:00:00Z");
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      event: { findMany: vi.fn().mockResolvedValue([{ id: "event-1", status: "PUBLISHED", startsAt: future, endsAt: future }]) },
      order: {
        findMany: vi.fn().mockResolvedValue([{
          id: "order-1",
          ambassadorId: "ambassador-1",
          commissionRateSnapshot: "10.00",
          total: "100.00",
          platformFee: "0.00",
          orderItems: [{ quantity: 1, product: { event: { id: "event-1", status: "PUBLISHED" } } }],
        }]),
      },
      ambassador: { findMany: vi.fn().mockResolvedValue([{ id: "ambassador-1", status: "SUSPENDED" }]) },
      eventAmbassador: { findMany: vi.fn().mockResolvedValue([]) },
      commission: { createMany: vi.fn() },
    };

    await expect(createTicketCommissionsForPaidOrders(tx, ["order-1"])).resolves.toBe(0);

    expect(tx.commission.createMany).not.toHaveBeenCalled();
  });

  it("reduces commission proportionally for a partial refund and keeps an audit record", async () => {
    const commission = makeCommission();
    const tx = makeAdjustmentTransaction(commission);

    await adjustCommissionForRefund(tx, {
      order: { id: "order-1", total: "100.00" },
      refund: { id: "refund-1", amount: "25.00" },
      actorId: "admin-1",
      reason: "Partial ticket refund",
    });

    expect(tx.commissionAdjustment.create).toHaveBeenCalledWith({
      data: {
        commissionId: "commission-1",
        refundId: "refund-1",
        type: "REDUCTION",
        ticketCountDelta: -1,
        grossAmountDelta: -2_500n,
        commissionAmountDelta: -250n,
        reason: "Partial ticket refund",
        actorId: "admin-1",
      },
    });
    expect(tx.ambassadorAuditLog.create).toHaveBeenCalledTimes(1);
  });

  it("records a paid commission refund as a clawback without changing paid status", async () => {
    const tx = makeAdjustmentTransaction(makeCommission({ status: "PAID" }));

    await adjustCommissionForRefund(tx, {
      order: { id: "order-1", total: "100.00" },
      refund: { id: "refund-full", amount: "100.00" },
      actorId: "admin-1",
      reason: "Full order refund",
    });

    expect(tx.commissionAdjustment.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        type: "CLAWBACK",
        ticketCountDelta: -4,
        grossAmountDelta: -10_000n,
        commissionAmountDelta: -1_000n,
      }),
    });
    expect(tx.commission.update).not.toHaveBeenCalled();
  });

  it("does not apply the same refund adjustment twice", async () => {
    const commission = makeCommission();
    const tx = makeAdjustmentTransaction(commission);
    tx.commission.findUnique
      .mockResolvedValueOnce(commission)
      .mockResolvedValueOnce({ ...commission, adjustments: [{ refundId: "refund-1" }] });

    await expect(adjustCommissionForRefund(tx, {
      order: { id: "order-1", total: "100.00" },
      refund: { id: "refund-1", amount: "25.00" },
      reason: "Partial ticket refund",
    })).resolves.toBeNull();

    expect(tx.commissionAdjustment.create).not.toHaveBeenCalled();
  });

  it("reverses unissued commissions when an event is cancelled", async () => {
    const commission = makeCommission({ status: "APPROVED" });
    const tx = makeAdjustmentTransaction(commission);
    tx.commission.findMany
      .mockResolvedValueOnce([{ id: commission.id }])
      .mockResolvedValueOnce([commission]);

    await expect(reverseEventCommissions(tx, {
      eventId: "event-1",
      actorId: "organizer-1",
      reason: "Event cancelled",
    })).resolves.toBe(1);

    expect(tx.commission.update).toHaveBeenCalledWith({
      where: { id: "commission-1" },
      data: { status: "REVERSED" },
    });
    expect(tx.commissionAdjustment.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ type: "REVERSAL", commissionAmountDelta: -1_000n }),
    });
  });

  it("does not debit seller proceeds for a late payment that was never credited", async () => {
    const tx = {
      order: {
        findUnique: vi.fn().mockResolvedValue({ id: "order-1", store: { userId: "seller-1" } }),
      },
      sellerLedgerEntry: {
        findFirst: vi.fn().mockResolvedValue(null),
        createMany: vi.fn(),
      },
    };

    await recordRefundDebit(tx, { id: "refund-1", orderId: "order-1", amount: "100.00" }, { requireEarning: true });

    expect(tx.sellerLedgerEntry.findFirst).toHaveBeenCalledOnce();
    expect(tx.sellerLedgerEntry.createMany).not.toHaveBeenCalled();
  });
});
