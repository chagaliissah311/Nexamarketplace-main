import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  guestCheckout: { findFirst: vi.fn(), findMany: vi.fn(), updateMany: vi.fn() },
  order: { findMany: vi.fn(), findUnique: vi.fn() },
  ticket: { findMany: vi.fn() },
}));
const emailMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/prisma", () => ({ default: prismaMock }));
vi.mock("@/lib/ticketEmail", () => ({ sendGuestTicketAccessEmail: emailMock }));

import {
  authorizeGuestTicketOrders,
  createGuestTicketRecoveryLinkForAdmin,
  createGuestTicketAccessToken,
  getGuestCheckoutByToken,
  hashGuestTicketAccessToken,
  listGuestTicketAccess,
  recoverGuestTicketAccess,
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
    prismaMock.guestCheckout.findMany.mockResolvedValue([]);
    prismaMock.guestCheckout.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.ticket.findMany.mockResolvedValue([]);
    emailMock.mockResolvedValue({ queued: true, provider: "resend" });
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

  it("rotates the private token and emails a fresh link for the checkout email", async () => {
    prismaMock.guestCheckout.findMany.mockResolvedValue([{
      id: checkout.id,
      tokenHash: "old-hash",
      name: checkout.name,
      email: checkout.email,
    }]);

    await expect(recoverGuestTicketAccess(" GUEST@example.com ", "https://nexa.example"))
      .resolves.toEqual({ sentCount: 1 });

    expect(prismaMock.guestCheckout.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { email: "guest@example.com", expiresAt: { gt: expect.any(Date) } },
    }));
    expect(prismaMock.guestCheckout.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: checkout.id, tokenHash: "old-hash", expiresAt: { gt: expect.any(Date) } },
      data: { tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/) },
    }));
    expect(emailMock).toHaveBeenCalledWith(expect.objectContaining({
      to: checkout.email,
      attendeeName: checkout.name,
      accessUrl: expect.stringMatching(/^https:\/\/nexa\.example\/guest\/tickets#[-_A-Za-z0-9]{43}$/),
    }));
  });

  it("restores the prior token hash if recovery email delivery fails", async () => {
    prismaMock.guestCheckout.findMany.mockResolvedValue([{
      id: checkout.id,
      tokenHash: "old-hash",
      name: checkout.name,
      email: checkout.email,
    }]);
    emailMock.mockRejectedValue(new Error("Email provider unavailable"));

    await expect(recoverGuestTicketAccess(checkout.email, "https://nexa.example"))
      .rejects.toThrow("Email provider unavailable");

    expect(prismaMock.guestCheckout.updateMany).toHaveBeenCalledTimes(2);
    expect(prismaMock.guestCheckout.updateMany.mock.calls[1][0]).toEqual({
      where: { id: checkout.id, tokenHash: expect.any(String) },
      data: { tokenHash: "old-hash" },
    });
  });

  it("creates a fresh private ticket link for an admin-specified email without sending it", async () => {
      prismaMock.order.findUnique.mockResolvedValue({
        id: "order-1",
        isPaid: true,
        status: "CONFIRMED",
        guestCheckout: {
          id: checkout.id,
          tokenHash: "old-hash",
          name: checkout.name,
          email: checkout.email,
          expiresAt: checkout.expiresAt,
        },
        orderItems: [{ product: { type: "IN_PERSON_SESSION" } }],
      });

      const result = await createGuestTicketRecoveryLinkForAdmin({
        orderId: "order-1",
        email: "  requested@example.com ",
        origin: "https://nexa.example",
      });

      expect(result).toMatchObject({
        orderId: "order-1",
        recipient: "requested@example.com",
        accessUrl: expect.stringMatching(/^https:\/\/nexa\.example\/guest\/tickets#[-_A-Za-z0-9]{43}$/),
      });
      expect(emailMock).not.toHaveBeenCalled();
      expect(prismaMock.guestCheckout.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: checkout.id, tokenHash: "old-hash", expiresAt: { gt: expect.any(Date) } },
        data: { tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/) },
      }));
  });

  it.each([
    [null, "ORDER_NOT_FOUND"],
    [{ id: "order-1", isPaid: false, status: "ORDER_PLACED", orderItems: [] }, "ORDER_NOT_ELIGIBLE_FOR_TICKET_RECOVERY"],
    [{ id: "order-1", isPaid: true, status: "CONFIRMED", guestCheckout: null, orderItems: [] }, "ORDER_NOT_GUEST_TICKET_ORDER"],
  ])("rejects orders that cannot receive a guest ticket recovery link", async (order, message) => {
    prismaMock.order.findUnique.mockResolvedValue(order);

    await expect(createGuestTicketRecoveryLinkForAdmin({
      orderId: "order-1",
      email: "requested@example.com",
      origin: "https://nexa.example",
    })).rejects.toThrow(message);

    expect(emailMock).not.toHaveBeenCalled();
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
