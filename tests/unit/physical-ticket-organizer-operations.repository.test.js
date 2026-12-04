import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(),
    eventAuditLog: { create: vi.fn() },
    eventCheckIn: { findUnique: vi.fn() },
    eventTicketTier: { update: vi.fn() },
    physicalTicketAudit: { create: vi.fn(), createMany: vi.fn() },
    physicalTicketPaymentAttempt: { count: vi.fn(), updateMany: vi.fn() },
    ticket: { delete: vi.fn(), findMany: vi.fn(), updateMany: vi.fn() },
    ticketBatch: { findUnique: vi.fn(), update: vi.fn() },
  };
  return { tx, prisma: { $transaction: vi.fn() } };
});

vi.mock("@/lib/prisma", () => ({ default: mocks.prisma }));

import {
  deleteOrganizerPhysicalTicketRecord,
  markPhysicalTicketCashPaidRecord,
  voidPhysicalTicketBatchRecord,
  voidPhysicalTicketRecord,
} from "@/modules/ticketing/ticketing.repository.js";

const ticketRow = (overrides = {}) => ({
  id: "ticket-1",
  eventId: "event-1",
  tierId: "tier-1",
  physicalBatchId: "batch-1",
  ticketCode: "LEGACY-CODE",
  shortCode: "CGT-ABCD-EFGH",
  status: "ACTIVE",
  paymentStatus: "UNPAID",
  voidedAt: null,
  batchNumber: 3,
  tierPriceKes: "300.00",
  batchVoidedAt: null,
  ownerId: "organizer-1",
  ...overrides,
});

function mockDeleteTicketRow(row = ticketRow()) {
  mocks.tx.$queryRaw
    .mockResolvedValueOnce([{ physicalBatchId: row.physicalBatchId }])
    .mockResolvedValueOnce([{ id: row.physicalBatchId }])
    .mockResolvedValueOnce([row]);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.prisma.$transaction.mockImplementation((callback) => callback(mocks.tx));
  mocks.tx.$queryRaw.mockResolvedValue([]);
  mocks.tx.eventCheckIn.findUnique.mockResolvedValue(null);
  mocks.tx.eventTicketTier.update.mockResolvedValue({});
  mocks.tx.physicalTicketPaymentAttempt.count.mockResolvedValue(0);
  mocks.tx.physicalTicketPaymentAttempt.updateMany.mockResolvedValue({ count: 0 });
  mocks.tx.ticket.delete.mockResolvedValue({});
  mocks.tx.ticket.findMany.mockResolvedValue([]);
  mocks.tx.ticket.updateMany.mockResolvedValue({ count: 1 });
  mocks.tx.ticketBatch.findUnique.mockResolvedValue({ batchNumber: 3 });
  mocks.tx.ticketBatch.update.mockResolvedValue({});
  mocks.tx.eventAuditLog.create.mockResolvedValue({});
  mocks.tx.physicalTicketAudit.create.mockResolvedValue({});
  mocks.tx.physicalTicketAudit.createMany.mockResolvedValue({ count: 0 });
});

describe("organizer physical-ticket repository safeguards", () => {
  it.each(["PENDING", "PAID", "VOID"])("refuses to delete a %s pay-first ticket", async (paymentStatus) => {
    mockDeleteTicketRow(ticketRow({ paymentStatus }));

    await expect(deleteOrganizerPhysicalTicketRecord("ticket-1", "organizer-1"))
      .rejects.toThrow("TICKET_CANNOT_DELETE");

    expect(mocks.tx.ticket.delete).not.toHaveBeenCalled();
  });

  it("refuses to delete any ticket that has a payment attempt", async () => {
    mockDeleteTicketRow();
    mocks.tx.physicalTicketPaymentAttempt.count.mockResolvedValueOnce(1);

    await expect(deleteOrganizerPhysicalTicketRecord("ticket-1", "organizer-1"))
      .rejects.toThrow("TICKET_CANNOT_DELETE");

    expect(mocks.tx.ticket.delete).not.toHaveBeenCalled();
  });

  it("writes durable audit metadata before deleting an unpaid pay-first ticket", async () => {
    mockDeleteTicketRow(ticketRow({ tierId: null }));

    await deleteOrganizerPhysicalTicketRecord("ticket-1", "organizer-1");

    expect(mocks.tx.physicalTicketAudit.create).toHaveBeenCalledWith({
      data: {
        ticketId: "ticket-1",
        batchId: "batch-1",
        actorId: "organizer-1",
        type: "VOIDED",
        meta: {
          action: "UNPAID_TICKET_DELETED",
          ticketCode: "LEGACY-CODE",
          shortCode: "CGT-ABCD-EFGH",
          batchNumber: 3,
        },
      },
    });
    expect(mocks.tx.physicalTicketAudit.create.mock.invocationCallOrder[0])
      .toBeLessThan(mocks.tx.ticket.delete.mock.invocationCallOrder[0]);
  });

  it("marks an eligible ticket paid in cash and audits its identifying metadata", async () => {
    mocks.tx.$queryRaw
      .mockResolvedValueOnce([{ physicalBatchId: "batch-1" }])
      .mockResolvedValueOnce([{ id: "batch-1" }])
      .mockResolvedValueOnce([ticketRow()]);

    await markPhysicalTicketCashPaidRecord("ticket-1", "organizer-1", false);

    expect(mocks.tx.ticket.updateMany).toHaveBeenCalledWith({
      where: { id: "ticket-1", paymentStatus: "UNPAID", voidedAt: null },
      data: expect.objectContaining({
        paymentStatus: "PAID",
        paymentMethod: "CASH",
        markedPaidBy: "organizer-1",
        paidAt: expect.any(Date),
      }),
    });
    expect(mocks.tx.physicalTicketAudit.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        type: "PAID_CASH",
        meta: expect.objectContaining({
          ticketCode: "LEGACY-CODE",
          shortCode: "CGT-ABCD-EFGH",
          batchNumber: 3,
        }),
      }),
    }));
  });

  it("voids paid or pending tickets without changing Ticket.status", async () => {
    mocks.tx.$queryRaw
      .mockResolvedValueOnce([{ physicalBatchId: "batch-1" }])
      .mockResolvedValueOnce([{ id: "batch-1" }])
      .mockResolvedValueOnce([ticketRow({ paymentStatus: "PAID" })]);

    await voidPhysicalTicketRecord("ticket-1", "organizer-1", false, "Refund requested");

    expect(mocks.tx.ticket.updateMany).toHaveBeenCalledWith({
      where: { id: "ticket-1", paymentStatus: "PAID", voidedAt: null },
      data: expect.objectContaining({ paymentStatus: "VOID", voidedAt: expect.any(Date) }),
    });
    expect(mocks.tx.physicalTicketPaymentAttempt.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { ticketId: "ticket-1", status: { in: ["INITIATED", "QUEUED"] } },
      data: expect.objectContaining({ status: "CANCELLED" }),
    }));
    expect(mocks.tx.eventAuditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: "PHYSICAL_TICKET_VOIDED" }),
    }));
  });

  it("voids every ticket in a batch with traceable per-ticket audit records", async () => {
    mocks.tx.$queryRaw.mockResolvedValueOnce([{
      id: "batch-1",
      eventId: "event-1",
      batchNumber: 3,
      tierPriceKes: "300.00",
      voidedAt: null,
      ownerId: "organizer-1",
    }]);
    mocks.tx.ticket.findMany.mockResolvedValueOnce([
      { id: "ticket-1", ticketCode: "LEGACY-CODE", shortCode: "CGT-ABCD-EFGH", paymentStatus: "UNPAID", status: "ACTIVE" },
      { id: "ticket-2", ticketCode: "LEGACY-CODE-2", shortCode: "CGT-JKLM-NPQR", paymentStatus: "PAID", status: "ACTIVE" },
    ]);
    mocks.tx.ticket.updateMany.mockResolvedValueOnce({ count: 2 });

    await voidPhysicalTicketBatchRecord("batch-1", "organizer-1", false, "Cancelled batch");

    expect(mocks.tx.ticket.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { physicalBatchId: "batch-1", paymentStatus: { in: ["UNPAID", "PENDING", "PAID"] }, voidedAt: null },
      data: expect.objectContaining({ paymentStatus: "VOID", voidedAt: expect.any(Date) }),
    }));
    expect(mocks.tx.physicalTicketAudit.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({
          ticketId: "ticket-1",
          meta: expect.objectContaining({
            action: "BATCH_VOIDED",
            ticketCode: "LEGACY-CODE",
            shortCode: "CGT-ABCD-EFGH",
            batchNumber: 3,
          }),
        }),
        expect.objectContaining({
          ticketId: "ticket-2",
          meta: expect.objectContaining({
            action: "BATCH_VOIDED",
            ticketCode: "LEGACY-CODE-2",
            shortCode: "CGT-JKLM-NPQR",
            batchNumber: 3,
          }),
        }),
      ]),
    });
  });
});
