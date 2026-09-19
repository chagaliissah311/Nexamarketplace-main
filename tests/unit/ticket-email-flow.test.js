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

  it("issues tickets for multiple tiers in the same order", async () => {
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
  });
});
