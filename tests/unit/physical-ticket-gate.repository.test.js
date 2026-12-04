import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  tx: {
    ticket: { updateMany: vi.fn(), findUnique: vi.fn() },
    eventCheckIn: { create: vi.fn() },
    eventAuditLog: { create: vi.fn() },
    physicalTicketAudit: { create: vi.fn() },
  },
  prisma: { $transaction: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ default: mocks.prisma }));

import { consumeTicket } from "@/modules/ticketing/ticketing.repository.js";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.prisma.$transaction.mockImplementation((callback) => callback(mocks.tx));
  mocks.tx.ticket.updateMany.mockResolvedValue({ count: 1 });
  mocks.tx.eventCheckIn.create.mockResolvedValue({ id: "checkin-1" });
  mocks.tx.eventAuditLog.create.mockResolvedValue({});
  mocks.tx.physicalTicketAudit.create.mockResolvedValue({});
});

describe("physical ticket atomic gate admission", () => {
  it("conditionally consumes a PAID pay-first ticket and audits admission", async () => {
    const ticket = {
      id: "ticket-1",
      eventId: "event-1",
      status: "ACTIVE",
      paymentStatus: "PAID",
      voidedAt: null,
      ticketCode: "LEGACY-CODE",
      shortCode: "CGT-ABCD-EFGH",
      physicalBatchId: "batch-1",
      physicalBatch: { batchNumber: 3, voidedAt: null },
    };

    await consumeTicket(ticket, "staff-1");

    expect(mocks.tx.ticket.updateMany).toHaveBeenCalledWith({
      where: {
        id: "ticket-1",
        status: "ACTIVE",
        paymentStatus: "PAID",
        voidedAt: null,
      },
      data: { status: "USED" },
    });
    expect(mocks.tx.eventCheckIn.create).toHaveBeenCalledWith({
      data: { eventId: "event-1", ticketId: "ticket-1", checkedInBy: "staff-1" },
    });
    expect(mocks.tx.physicalTicketAudit.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        ticketId: "ticket-1",
        batchId: "batch-1",
        type: "SCAN_ADMITTED",
        meta: expect.objectContaining({
          shortCode: "CGT-ABCD-EFGH",
          batchNumber: 3,
        }),
      }),
    });
  });

  it("does not consume UNPAID or PENDING pay-first tickets", async () => {
    for (const paymentStatus of ["UNPAID", "PENDING"]) {
      await expect(consumeTicket({
        id: "ticket-1",
        eventId: "event-1",
        status: "ACTIVE",
        paymentStatus,
        shortCode: "CGT-ABCD-EFGH",
      }, "staff-1")).rejects.toThrow("TICKET_UNPAID");
    }
    expect(mocks.tx.ticket.updateMany).not.toHaveBeenCalled();
  });

  it("uses the existing status-only update for legacy tickets", async () => {
    await consumeTicket({
      id: "legacy-ticket",
      eventId: "event-1",
      status: "ACTIVE",
      paymentStatus: null,
    }, "staff-1");

    expect(mocks.tx.ticket.updateMany).toHaveBeenCalledWith({
      where: { id: "legacy-ticket", status: "ACTIVE" },
      data: { status: "USED" },
    });
  });
});
