import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(),
    eventTicketTier: { update: vi.fn() },
    ticketBatch: { aggregate: vi.fn(), create: vi.fn(), findUnique: vi.fn() },
    ticket: { createMany: vi.fn(), findFirst: vi.fn() },
    eventAuditLog: { create: vi.fn() },
    physicalTicketAudit: { create: vi.fn() },
  };
  return { tx, prisma: { $transaction: vi.fn() } };
});

vi.mock("@/lib/prisma", () => ({ default: mocks.prisma }));
import { createPhysicalTicketBatch } from "@/modules/ticketing/ticketing.repository.js";

const tickets = [
  { ticketCode: "LEGACY-CODE-1", shortCode: "CGT-ABCD-EFGH", qrCode: "qr1" },
  { ticketCode: "LEGACY-CODE-2", shortCode: "CGT-JKLM-NPQR", qrCode: "qr2" },
];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.prisma.ticketBatch = { findUnique: vi.fn().mockResolvedValue(null) };
  mocks.tx.$queryRaw
    .mockResolvedValueOnce([{
      id: "tier1",
      eventId: "event1",
      capacity: 20,
      soldCount: 0,
      price: "300.00",
      isActive: true,
      saleStartsAt: null,
      saleEndsAt: null,
    }])
    .mockResolvedValueOnce([{ id: "event1", status: "PUBLISHED", ticketingEnabled: true, storeId: "store1" }]);
  mocks.tx.ticket.findFirst.mockResolvedValue(null);
  mocks.tx.ticketBatch.aggregate.mockResolvedValue({ _max: { batchNumber: 4 } });
  mocks.tx.ticketBatch.create.mockResolvedValue({ id: "batch1" });
  mocks.tx.ticketBatch.findUnique.mockResolvedValue({ id: "batch1", batchNumber: 5, tickets });
  mocks.prisma.$transaction.mockImplementation((callback) => callback(mocks.tx));
});

describe("createPhysicalTicketBatch pay-first path", () => {
  it("creates the batch, tickets, price snapshot, and audit in one transaction", async () => {
    await createPhysicalTicketBatch({
      eventId: "event1",
      tierId: "tier1",
      actorId: "organizer1",
      requestId: "request-1234567890",
      quantity: 2,
      tickets,
      payFirst: true,
      label: "Front desk",
      sellerId: "seller1",
    });

    expect(mocks.prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(mocks.tx.ticketBatch.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        eventId: "event1",
        tierId: "tier1",
        requestId: "request-1234567890",
        quantity: 2,
        tierPriceKes: 300,
        batchNumber: 5,
        label: "Front desk",
        sellerId: "seller1",
      }),
      select: { id: true },
    });
    expect(mocks.tx.ticket.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({
          physicalBatchId: "batch1",
          price: "300.00",
          paymentStatus: "UNPAID",
          shortCode: "CGT-ABCD-EFGH",
        }),
      ]),
    });
    expect(mocks.tx.physicalTicketAudit.create).toHaveBeenCalledWith({
      data: {
        batchId: "batch1",
        actorId: "organizer1",
        type: "BATCH_CREATED",
        meta: {
          batchNumber: 5,
          ticketCode: tickets.map((ticket) => ticket.ticketCode),
          shortCode: tickets.map((ticket) => ticket.shortCode),
          tierId: "tier1",
          quantity: 2,
        },
      },
    });
  });

  it("checks stored short-code collisions before inserting", async () => {
    mocks.tx.ticket.findFirst.mockResolvedValueOnce({ id: "existing-ticket" });

    await expect(createPhysicalTicketBatch({
      eventId: "event1",
      tierId: "tier1",
      actorId: "organizer1",
      requestId: "request-1234567890",
      quantity: 2,
      tickets,
      payFirst: true,
    })).rejects.toThrow("PHYSICAL_TICKET_CODE_COLLISION");

    expect(mocks.tx.ticket.createMany).not.toHaveBeenCalled();
  });
});
