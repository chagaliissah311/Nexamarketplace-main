import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  coupon: { findUnique: vi.fn() },
  guestCheckout: { create: vi.fn(), findUnique: vi.fn() },
  order: { create: vi.fn(), findMany: vi.fn(), findFirst: vi.fn() },
  product: { findMany: vi.fn() },
  store: { findMany: vi.fn() },
  user: { findUnique: vi.fn(), update: vi.fn() },
  $transaction: vi.fn(),
}));
const resolveAttributionMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/prisma", () => ({ default: prismaMock }));
vi.mock("@/modules/entertainment/index.js", () => ({ createPurchaseEntitlements: vi.fn() }));
vi.mock("@/modules/ambassadors/index.js", () => ({ resolveAmbassadorAttribution: resolveAttributionMock }));

import { placeOrder } from "@/modules/orders";

const checkout = {
  requestId: "00000000-0000-4000-8000-000000000001",
  tokenHash: "a".repeat(64),
  contact: { name: "Guest Buyer", email: "guest@example.com", phone: "254700000000" },
};

function eventProduct() {
  return {
    id: "event-product",
    price: 99,
    type: "IN_PERSON_SESSION",
    isCustomService: false,
    maxCapacity: 10,
    name: "Event",
    storeId: "store-1",
    ticketsSold: 0,
    event: {
      id: "event-1",
      status: "PUBLISHED",
      ticketingEnabled: true,
      ambassadorDiscountRate: 0,
      startsAt: new Date("2027-01-01T00:00:00.000Z"),
      ticketTiers: [{
        id: "tier-1",
        isActive: true,
        price: 25,
        capacity: 10,
        soldCount: 0,
      }],
    },
  };
}

function validInput(overrides = {}) {
  return {
    items: [{
      productId: "event-product",
      quantity: 1,
      ticketTierId: "tier-1",
      price: 0.01,
      attendeeData: { name: "Guest Buyer", email: "guest@example.com", phone: "254700000000" },
    }],
    paymentMethod: "NEXAPAY",
    checkoutRequestId: checkout.requestId,
    guestCheckout: checkout,
    ...overrides,
  };
}

describe("guest ticket checkout service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("ENABLE_GUEST_TICKET_CHECKOUT", "true");
    vi.stubEnv("NEXA_PAY_SECRET_KEY", "test-nexapay-secret");
    vi.stubEnv("NEXA_PAY_WEBHOOK_SECRET", "test-nexapay-webhook-secret");
    vi.stubEnv("PAYHERO_BASIC_AUTH_TOKEN", "test-payhero-token");
    vi.stubEnv("PAYHERO_CHANNEL_ID", "123");
    prismaMock.coupon.findUnique.mockResolvedValue(null);
    prismaMock.guestCheckout.findUnique.mockResolvedValue(null);
    prismaMock.product.findMany.mockResolvedValue([eventProduct()]);
    prismaMock.store.findMany.mockResolvedValue([{
      id: "store-1",
      userId: "vendor-1",
      user: { email: "vendor@example.com", phoneNumber: "254711111111" },
    }]);
    prismaMock.order.findMany.mockResolvedValue([]);
    prismaMock.order.findFirst.mockResolvedValue(null);
    prismaMock.guestCheckout.create.mockResolvedValue({ id: "guest-checkout-1" });
    prismaMock.order.create.mockResolvedValue({
      id: "order-1",
      total: 25,
      orderItems: [{ productId: "event-product", quantity: 1, price: 25 }],
    });
    prismaMock.$transaction.mockImplementation((actions) => Promise.all(actions));
    resolveAttributionMock.mockResolvedValue(null);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("creates guest ticket orders using database tier pricing, not client price", async () => {
    const orders = await placeOrder(null, validInput());

    expect(orders).toHaveLength(1);
    expect(prismaMock.order.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        guestCheckoutId: expect.any(String),
        total: 25,
        orderItems: {
          create: [expect.objectContaining({ price: 25, ticketTierId: "tier-1" })],
        },
      }),
    }));
    expect(prismaMock.order.create.mock.calls[0][0].data.userId).toBeUndefined();
    expect(prismaMock.order.create.mock.calls[0][0].data.guestCheckoutId)
      .toBe(prismaMock.guestCheckout.create.mock.calls[0][0].data.id);
    expect(prismaMock.guestCheckout.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        requestId: checkout.requestId,
        tokenHash: checkout.tokenHash,
        email: "guest@example.com",
      }),
    }));
  });

  it("rejects event checkout without an explicitly selected ticket tier", async () => {
    const input = validInput({
      items: [{ productId: "event-product", quantity: 1, attendeeData: validInput().items[0].attendeeData }],
    });

    await expect(placeOrder("buyer-1", input)).rejects.toThrow("Ticket tier is required for");
    expect(prismaMock.order.create).not.toHaveBeenCalled();
  });

  it("rejects event checkout with a tier that is unavailable", async () => {
    const input = validInput({
      items: [{ ...validInput().items[0], ticketTierId: "unavailable-tier" }],
    });

    await expect(placeOrder("buyer-1", input)).rejects.toThrow("Ticket tier is unavailable for");
    expect(prismaMock.order.create).not.toHaveBeenCalled();
  });

  it("rejects event checkout with missing attendee credentials", async () => {
    const missingAttendee = validInput({
      items: [{ ...validInput().items[0], attendeeData: null }],
    });

    await expect(placeOrder("buyer-1", missingAttendee)).rejects.toThrow("Ticket tier attendee details are invalid");
    expect(prismaMock.order.create).not.toHaveBeenCalled();
  });

  it("rejects event checkout with invalid attendee credentials", async () => {
    const invalidAttendee = validInput({
      items: [{
        ...validInput().items[0],
        attendeeData: { name: "Guest Buyer", email: "not-an-email", phone: "254700000000" },
      }],
    });

    await expect(placeOrder("buyer-1", invalidAttendee)).rejects.toThrow("Ticket tier attendee details are invalid");
    expect(prismaMock.order.create).not.toHaveBeenCalled();
  });

  it("allows guest ticket checkout by default when no opt-out is configured", async () => {
    delete process.env.ENABLE_GUEST_TICKET_CHECKOUT;

    const orders = await placeOrder(null, validInput());

    expect(orders).toHaveLength(1);
  });

  it("allows guest buyers when only their phone matches the store owner", async () => {
    prismaMock.store.findMany.mockResolvedValue([{
      id: "store-1",
      userId: "vendor-1",
      user: { email: "vendor@example.com", phoneNumber: checkout.contact.phone },
    }]);

    await expect(placeOrder(null, validInput())).resolves.toHaveLength(1);
  });

  it("blocks guest checkout when both contact details match the store owner", async () => {
    prismaMock.store.findMany.mockResolvedValue([{
      id: "store-1",
      userId: "vendor-1",
      user: { email: checkout.contact.email, phoneNumber: checkout.contact.phone },
    }]);

    await expect(placeOrder(null, validInput())).rejects.toThrow("You cannot order your own products.");
    expect(prismaMock.order.create).not.toHaveBeenCalled();
  });

  it("rejects guest checkout when the server flag is disabled", async () => {
    vi.stubEnv("ENABLE_GUEST_TICKET_CHECKOUT", "false");

    await expect(placeOrder(null, validInput())).rejects.toThrow("Guest ticket checkout is disabled");
    expect(prismaMock.product.findMany).not.toHaveBeenCalled();
  });

  it("rejects guest purchases using a disabled payment provider", async () => {
    await expect(placeOrder(null, validInput({ paymentMethod: "PESAPAL" })))
      .rejects.toThrow("Payment method PESAPAL is not supported");
    expect(prismaMock.product.findMany).not.toHaveBeenCalled();
  });

  it("accepts PayHero for guest ticket checkout when configured", async () => {
    const orders = await placeOrder(null, validInput({ paymentMethod: "PAYHERO" }));

    expect(orders).toHaveLength(1);
    expect(prismaMock.order.create.mock.calls[0][0].data.paymentMethod).toBe("PAYHERO");
  });

  it("rejects a guest non-ticket order regardless of client-supplied ticket metadata", async () => {
    prismaMock.product.findMany.mockResolvedValue([{
      ...eventProduct(),
      type: "PHYSICAL_PRODUCT",
      event: null,
    }]);

    await expect(placeOrder(null, validInput())).rejects.toThrow("Guest checkout is only available for tickets");
    expect(prismaMock.order.create).not.toHaveBeenCalled();
  });

  it("returns an existing order for a matching private idempotency credential", async () => {
    const existing = {
      id: "guest-checkout-1",
      tokenHash: checkout.tokenHash,
      expiresAt: new Date(Date.now() + 60_000),
    };
    const previousOrders = [{ id: "order-1", orderItems: [] }];
    prismaMock.guestCheckout.findUnique.mockResolvedValue(existing);
    prismaMock.order.findMany.mockResolvedValue(previousOrders);

    await expect(placeOrder(null, validInput())).resolves.toBe(previousOrders);
    expect(prismaMock.product.findMany).not.toHaveBeenCalled();
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("does not reveal or reuse an idempotency key with a different credential", async () => {
    prismaMock.guestCheckout.findUnique.mockResolvedValue({
      id: "guest-checkout-1",
      tokenHash: "b".repeat(64),
      expiresAt: new Date(Date.now() + 60_000),
    });

    await expect(placeOrder(null, validInput())).rejects.toThrow("GUEST_CHECKOUT_REPLAY_FORBIDDEN");
    expect(prismaMock.order.findMany).not.toHaveBeenCalled();
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });
});
