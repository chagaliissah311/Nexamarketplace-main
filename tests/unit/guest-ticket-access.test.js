import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  guestCheckout: { findFirst: vi.fn() },
  order: { findMany: vi.fn() },
  ticket: { findMany: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ default: prismaMock }));

import {
  authorizeGuestTicketOrders,
  createGuestTicketAccessToken,
  getGuestCheckoutByToken,
  hashGuestTicketAccessToken,
  listGuestTicketAccess,
} from "@/modules/orders";

describe("guest ticket access", () => {
  const token = "A".repeat(43);
  const checkout = {
    id: "guest-checkout-1",
    name: "Guest Buyer",
    email: "guest@example.com",
    expiresAt: new Date(Date.now() + 60_000),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.guestCheckout.findFirst.mockResolvedValue(checkout);
    prismaMock.ticket.findMany.mockResolvedValue([]);
  });

  it("generates an unguessable token and stores only its one-way digest", () => {
    const first = createGuestTicketAccessToken();
    const second = createGuestTicketAccessToken();

    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(second).not.toBe(first);
    expect(hashGuestTicketAccessToken(first)).toMatch(/^[a-f0-9]{64}$/);
    expect(hashGuestTicketAccessToken(first)).not.toBe(first);
  });

  it("rejects malformed or expired access tokens", async () => {
    await expect(getGuestCheckoutByToken("bad")).resolves.toBeNull();
    prismaMock.guestCheckout.findFirst.mockResolvedValue(null);
    await expect(getGuestCheckoutByToken(token)).resolves.toBeNull();
  });

  it("authorizes only ticket orders owned by the private guest checkout", async () => {
    prismaMock.order.findMany.mockResolvedValue([{
      id: "order-1",
      orderItems: [{ ticketTierId: "tier-1", product: { type: "IN_PERSON_SESSION" } }],
    }]);

    const result = await authorizeGuestTicketOrders(token, ["order-1"]);

    expect(result.id).toBe(checkout.id);
    expect(prismaMock.order.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: { in: ["order-1"] }, guestCheckoutId: checkout.id },
    }));
  });

  it("does not authorize guessed order IDs or non-ticket purchases", async () => {
    prismaMock.order.findMany.mockResolvedValue([]);
    await expect(authorizeGuestTicketOrders(token, ["another-buyers-order"])).resolves.toBeNull();

    prismaMock.order.findMany.mockResolvedValue([{
      id: "order-1",
      orderItems: [{ ticketTierId: "forged-tier", product: { type: "PHYSICAL_PRODUCT" } }],
    }]);
    await expect(authorizeGuestTicketOrders(token, ["order-1"])).resolves.toBeNull();
  });

  it("rejects duplicate or malformed identifiers before querying orders", async () => {
    await expect(authorizeGuestTicketOrders(token, ["order-1", "order-1"])).resolves.toBeNull();
    await expect(authorizeGuestTicketOrders(token, [""])).resolves.toBeNull();
    expect(prismaMock.order.findMany).not.toHaveBeenCalled();
  });

  it("returns ticket data only from the session bound to the private token", async () => {
    prismaMock.order.findMany.mockResolvedValue([{
      status: "CONFIRMED",
      isPaid: true,
      total: "25.00",
      paymentMethod: "PAYHERO",
      createdAt: new Date(),
      tickets: [{
        ticketCode: "TICKET-1",
        status: "ACTIVE",
        qrCode: "data:image/png;base64,abc",
        attendeeName: "Guest Buyer",
        attendeeEmail: "guest@example.com",
        price: "25.00",
        event: { title: "Test Event", startsAt: new Date(), venue: "Nairobi" },
        tier: { name: "General" },
      }],
      orderItems: [{ ticketTierId: "tier-1", quantity: 1, attendeeData: null, product: { event: { id: "event-1" } } }],
    }]);

    const result = await listGuestTicketAccess(token);

    expect(result.orders[0].tickets[0].ticketCode).toBe("TICKET-1");
    expect(prismaMock.order.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { guestCheckoutId: checkout.id },
    }));
    expect(prismaMock.order.findMany.mock.calls[0][0].select.tickets.where.status).toEqual({ in: ["ACTIVE", "USED"] });
    expect(prismaMock.order.findMany.mock.calls[0][0]).not.toHaveProperty("where.id");
  });

  it("includes used tickets so guest access does not mistake issued credentials for missing tickets", async () => {
    prismaMock.order.findMany.mockResolvedValue([{
      status: "CONFIRMED",
      isPaid: true,
      total: "25.00",
      paymentMethod: "PAYHERO",
      createdAt: new Date(),
      tickets: [{
        ticketCode: "TICKET-USED",
        status: "USED",
        price: "25.00",
        event: { title: "Test Event", startsAt: new Date(), venue: "Nairobi" },
        tier: { name: "General" },
      }],
      orderItems: [],
    }]);

    const result = await listGuestTicketAccess(token);

    expect(result.orders[0].tickets).toEqual([expect.objectContaining({
      ticketCode: "TICKET-USED",
      status: "USED",
    })]);
  });

  it("recovers active credentials that have no order link but match this checkout's email and event tier", async () => {
    prismaMock.order.findMany.mockResolvedValue([{
      id: "order-1",
      status: "CONFIRMED",
      isPaid: true,
      total: "25.00",
      paymentMethod: "PAYHERO",
      createdAt: new Date(),
      tickets: [],
      orderItems: [{
        ticketTierId: "tier-1",
        quantity: 1,
        attendeeData: null,
        product: { event: { id: "event-1" } },
      }],
    }]);
    prismaMock.ticket.findMany.mockResolvedValue([{
      eventId: "event-1",
      tierId: "tier-1",
      ticketCode: "TICKET-ORPHAN",
      status: "ACTIVE",
      qrCode: "data:image/png;base64,abc",
      attendeeName: "Guest Buyer",
      attendeeEmail: "guest@example.com",
      price: "25.00",
      event: { title: "Test Event", startsAt: new Date(), venue: "Nairobi" },
      tier: { name: "General" },
    }]);

    const result = await listGuestTicketAccess(token);

    expect(prismaMock.ticket.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        orderId: null,
        eventId: { in: ["event-1"] },
        attendeeEmail: { in: ["guest@example.com"], mode: "insensitive" },
        status: { in: ["ACTIVE", "USED"] },
      },
    }));
    expect(result.orders[0].tickets[0]).toEqual(expect.objectContaining({
      ticketCode: "TICKET-ORPHAN",
      status: "ACTIVE",
    }));
  });
});
