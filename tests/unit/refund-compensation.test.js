import { describe, expect, it, vi } from "vitest";
import { compensateFailedRefund } from "@/modules/ambassadors/refund-compensation.service.js";

function compensationTransaction({ commissionStatus = "APPROVED", eventStatus = "PUBLISHED" } = {}) {
  return {
    commission: {
      findUnique: vi.fn().mockResolvedValue({
        id: "commission-1",
        ambassadorId: "ambassador-1",
        eventId: "event-1",
        status: commissionStatus,
        commissionAmount: 1_000n,
        adjustments: [{
          refundId: "refund-1",
          ticketCountDelta: -1,
          grossAmountDelta: -500n,
          commissionAmountDelta: -50n,
        }],
        event: { startsAt: new Date("2030-01-01"), endsAt: null, status: eventStatus },
      }),
      update: vi.fn(),
    },
    commissionAdjustment: { create: vi.fn().mockResolvedValue({}) },
    ambassadorAuditLog: { create: vi.fn().mockResolvedValue({}) },
    order: { findUnique: vi.fn().mockResolvedValue({ store: { userId: "seller-1" } }) },
    sellerLedgerEntry: {
      findFirst: vi.fn().mockResolvedValue({ id: "seller-debit" }),
      createMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  };
}

describe("failed refund compensation", () => {
  it("restores seller debit and ambassador commission adjustment", async () => {
    const tx = compensationTransaction();

    await compensateFailedRefund(tx, {
      refund: { id: "refund-1", amount: "5.00" },
      order: { id: "order-1" },
      actorId: "admin-1",
      reason: "Provider rejected payment",
    });

    expect(tx.commissionAdjustment.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        commissionId: "commission-1",
        type: "RESTORATION",
        ticketCountDelta: 1,
        grossAmountDelta: 500n,
        commissionAmountDelta: 50n,
      }),
    });
    expect(tx.sellerLedgerEntry.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({
        entryType: "REFUND",
        amount: "-5.00",
        referenceType: "REFUND_FAILURE",
        referenceId: "refund-1",
      })],
      skipDuplicates: true,
    });
  });

  it("does not reopen a reversed commission if the event itself was cancelled", async () => {
    const tx = compensationTransaction({ commissionStatus: "REVERSED", eventStatus: "CANCELLED" });

    await compensateFailedRefund(tx, {
      refund: { id: "refund-1", amount: "5.00" },
      order: { id: "order-1" },
      actorId: "admin-1",
      reason: "Provider rejected payment",
    });

    expect(tx.commission.update).not.toHaveBeenCalled();
  });
});
