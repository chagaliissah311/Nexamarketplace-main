import { beforeEach, describe, expect, it, vi } from "vitest";

const sendTicketEmail = vi.fn();
const findUser = vi.fn();

vi.mock("@/lib/ticketEmail", () => ({
  sendTicketEmail,
}));

vi.mock("@/modules/identity", () => ({
  findUser,
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    $queryRaw: vi.fn().mockResolvedValue([{ id: "event_1", status: "PUBLISHED" }]),
    event: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
    eventTicketTier: { findFirst: vi.fn(), create: vi.fn() },
    ticket: { count: vi.fn(), create: vi.fn(), findMany: vi.fn() },
    eventWaitlistEntry: { create: vi.fn() },
    accessGrant: { create: vi.fn() },
    store: { findUnique: vi.fn() },
    subscriptionPlan: { findFirst: vi.fn(), create: vi.fn() },
    userSubscription: { create: vi.fn() },
  },
}));

const { createPurchaseEntitlements } = await import("@/modules/entertainment/index.js");
const prisma = (await import("@/lib/prisma")).default;

describe("ticket email flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findUser.mockResolvedValue({ id: "user_1", name: "Test Buyer", email: "buyer@example.com" });
    prisma.event.findFirst.mockResolvedValue({ id: "event_1" });
    prisma.eventTicketTier.findFirst.mockResolvedValue({ id: "tier_1", name: "Standard Admission" });
    prisma.ticket.findMany.mockResolvedValue([]);
    prisma.ticket.count.mockResolvedValue(0);
    prisma.ticket.create.mockImplementation(async ({ data }) => ({
      id: "ticket_1",
      ...data,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
    prisma.event.create.mockResolvedValue({ id: "event_1", title: "Launch Night", slug: "launch-night", venue: "Nairobi" });
    prisma.event.update.mockResolvedValue({ id: "event_1", title: "Launch Night", slug: "launch-night", venue: "Nairobi" });
  });

  it("sends a ticket email after issuing a live event entitlement", async () => {
    const result = await createPurchaseEntitlements({
      userId: "user_1",
      orderId: "order_1",
      product: {
        id: "prod_live",
        name: "Launch Night",
        type: "IN_PERSON_SESSION",
        price: 1500,
        maxCapacity: 300,
        description: "Live show",
        location: "Nairobi",
        eventDate: new Date("2026-10-02T19:00:00Z"),
      },
      quantity: 1,
    });

    expect(result).toHaveLength(1);
    expect(sendTicketEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "buyer@example.com",
        attendeeName: "Test Buyer",
        eventTitle: "Launch Night",
        ticketTier: "Standard Admission",
        venue: "Nairobi",
      }),
    );
  });

  it("issues the selected tier for different purchases", async () => {
    const prisma = (await import("@/lib/prisma")).default;
    prisma.eventTicketTier.findFirst
      .mockResolvedValueOnce({ id: "tier_early", name: "Early Bird", price: 100 })
      .mockResolvedValueOnce({ id: "tier_vip", name: "VIP", price: 300 });
    prisma.ticket.findMany.mockResolvedValue([]);

    await createPurchaseEntitlements({
      userId: "user_1",
      orderId: "order_1",
      ticketTierId: "tier_early",
      product: { id: "prod_live", name: "Launch Night", type: "IN_PERSON_SESSION", price: 100, maxCapacity: 300 },
      quantity: 1,
    });
    await createPurchaseEntitlements({
      userId: "user_1",
      orderId: "order_1",
      ticketTierId: "tier_vip",
      product: { id: "prod_live", name: "Launch Night", type: "IN_PERSON_SESSION", price: 300, maxCapacity: 300 },
      quantity: 1,
    });

    expect(prisma.ticket.create).toHaveBeenCalledTimes(2);
    expect(prisma.ticket.create.mock.calls.map(([call]) => call.data.tierId)).toEqual(["tier_early", "tier_vip"]);
    expect(prisma.ticket.create.mock.calls.map(([call]) => call.data.seatLabel)).toEqual([null, null]);
    expect(sendTicketEmail.mock.calls.map(([call]) => call.ticketTier)).toEqual(["Early Bird", "VIP"]);
  });

  it("honors a purchased tier after the organizer disables new sales", async () => {
    prisma.eventTicketTier.findFirst.mockResolvedValue({ id: "vip", name: "VIP", price: 300, isActive: false });
    await createPurchaseEntitlements({ userId: "user_1", orderId: "order_1", ticketTierId: "vip", product: { id: "prod_live", type: "IN_PERSON_SESSION", price: 100 } });
    expect(prisma.eventTicketTier.findFirst).toHaveBeenCalledWith({ where: { id: "vip", eventId: "event_1" } });
    expect(prisma.ticket.create).toHaveBeenCalledWith({ data: expect.objectContaining({ tierId: "vip", price: 300, seatLabel: null }) });
  });

  it("does not revive a deleted event or issue replacement tickets", async () => {
    prisma.event.findFirst.mockResolvedValueOnce({ id: "event_1", status: "DELETED" });
    prisma.$queryRaw.mockResolvedValueOnce([{ id: "event_1", status: "DELETED" }]);

    await expect(createPurchaseEntitlements({
      userId: "user_1",
      orderId: "order_1",
      product: { id: "prod_live", type: "IN_PERSON_SESSION", price: 100 },
    })).rejects.toThrow("EVENT_DELETED");

    expect(prisma.event.update).not.toHaveBeenCalled();
    expect(prisma.ticket.create).not.toHaveBeenCalled();
  });

  it("does not issue another entry code when an older ticket has the wrong tier", async () => {
    prisma.eventTicketTier.findFirst.mockResolvedValue({ id: "vip", name: "VIP", price: 300 });
    prisma.ticket.findMany.mockResolvedValue([{ id: "legacy-standard-ticket" }]);
    const result = await createPurchaseEntitlements({ userId: "user_1", orderId: "order_1", ticketTierId: "vip", product: { id: "prod_live", type: "IN_PERSON_SESSION", price: 100 } });
    expect(prisma.ticket.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { eventId: "event_1", orderId: "order_1" } }));
    expect(result).toEqual([{ id: "legacy-standard-ticket" }]);
    expect(prisma.ticket.create).not.toHaveBeenCalled();
  });

  it("does not silently replace a missing purchased tier with standard admission", async () => {
    prisma.eventTicketTier.findFirst.mockResolvedValue(null);
    await expect(createPurchaseEntitlements({ userId: "user_1", orderId: "order_1", ticketTierId: "missing", product: { id: "prod_live", type: "IN_PERSON_SESSION", price: 100 } })).rejects.toThrow("Purchased ticket tier could not be found");
    expect(prisma.ticket.create).not.toHaveBeenCalled();
    expect(prisma.eventTicketTier.create).not.toHaveBeenCalled();
  });
});
