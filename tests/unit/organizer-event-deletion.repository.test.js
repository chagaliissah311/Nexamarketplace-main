import { beforeEach, describe, expect, it, vi } from "vitest";

const { prisma } = vi.hoisted(() => ({
  prisma: {
    $transaction: vi.fn(),
    $queryRaw: vi.fn(),
    ticket: { count: vi.fn(), deleteMany: vi.fn() },
    physicalTicketPaymentAttempt: { updateMany: vi.fn() },
    ticketBatch: { deleteMany: vi.fn() },
    eventTicketTier: { deleteMany: vi.fn() },
    event: { update: vi.fn() },
    product: { updateMany: vi.fn() },
    eventAuditLog: { create: vi.fn() },
  },
}));

vi.mock("@/lib/prisma", () => ({ default: prisma }));

import { deleteOrganizerEvent } from "@/modules/entertainment";

describe("organizer event deletion", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation((callback) => callback(prisma));
    prisma.$queryRaw.mockResolvedValue([{
      id: "event-1",
      storeId: "store-1",
      productId: "product-1",
      title: "Launch Night",
    }]);
    prisma.ticket.count.mockResolvedValue(3);
    prisma.ticket.deleteMany.mockResolvedValue({ count: 3 });
    prisma.physicalTicketPaymentAttempt.updateMany.mockResolvedValue({ count: 1 });
    prisma.ticketBatch.deleteMany.mockResolvedValue({ count: 1 });
    prisma.eventTicketTier.deleteMany.mockResolvedValue({ count: 2 });
    prisma.event.update.mockResolvedValue({});
    prisma.product.updateMany.mockResolvedValue({ count: 1 });
    prisma.eventAuditLog.create.mockResolvedValue({});
  });

  it("removes sold and unsold tickets while preserving financial history", async () => {
    await expect(deleteOrganizerEvent("organizer-1", "event-1")).resolves.toEqual({
      id: "event-1",
      title: "Launch Night",
      ticketCount: 3,
    });

    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(prisma.ticket.deleteMany).toHaveBeenCalledWith({ where: { eventId: "event-1" } });
    expect(prisma.ticketBatch.deleteMany).toHaveBeenCalledWith({ where: { eventId: "event-1" } });
    expect(prisma.eventTicketTier.deleteMany).toHaveBeenCalledWith({ where: { eventId: "event-1" } });
    expect(prisma.physicalTicketPaymentAttempt.updateMany).toHaveBeenCalledWith({
      where: { ticket: { is: { eventId: "event-1" } } },
      data: { ticketId: null },
    });
    expect(prisma.event.update).toHaveBeenCalledWith({
      where: { id: "event-1" },
      data: { status: "DELETED", ticketingEnabled: false },
    });
    expect(prisma.product.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "product-1", storeId: "store-1" },
      data: expect.objectContaining({ isAvailable: false }),
    }));
    expect(prisma.eventAuditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        eventId: "event-1",
        actorId: "organizer-1",
        action: "EVENT_DELETED",
        details: { ticketCount: 3 },
      }),
    }));
  });

  it("rejects deletion when the caller does not own the event", async () => {
    prisma.$queryRaw.mockResolvedValue([]);

    await expect(deleteOrganizerEvent("other-user", "event-1")).rejects.toThrow("EVENT_FORBIDDEN");

    expect(prisma.ticket.deleteMany).not.toHaveBeenCalled();
    expect(prisma.event.update).not.toHaveBeenCalled();
  });

  it("does not continue the deletion after a ticket operation fails", async () => {
    prisma.ticket.deleteMany.mockRejectedValue(new Error("ticket delete failed"));

    await expect(deleteOrganizerEvent("organizer-1", "event-1")).rejects.toThrow("ticket delete failed");

    expect(prisma.event.update).not.toHaveBeenCalled();
    expect(prisma.product.updateMany).not.toHaveBeenCalled();
    expect(prisma.$transaction).toHaveBeenCalledOnce();
  });
});