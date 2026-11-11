import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  $transaction: vi.fn(),
  order: { findMany: vi.fn(), updateMany: vi.fn() },
}));
const getPayHeroStatusMock = vi.hoisted(() => vi.fn());
const initiatePayHeroMock = vi.hoisted(() => vi.fn());
const lockEventsMock = vi.hoisted(() => vi.fn());
const cancelledMock = vi.hoisted(() => vi.fn());
const classifyListingMock = vi.hoisted(() => vi.fn(() => "EVENT"));
const listingKindMock = vi.hoisted(() => ({ EVENT: "EVENT" }));

vi.mock("@/lib/prisma", () => ({ default: prismaMock }));
vi.mock("@/lib/payhero", () => ({
  getPayHeroTransactionStatus: getPayHeroStatusMock,
  initiatePayHeroPayment: initiatePayHeroMock,
}));
vi.mock("@/modules/catalog/index.js", () => ({
  classifyListing: classifyListingMock,
  LISTING_KIND: listingKindMock,
}));
vi.mock("@/modules/earnings", () => ({
  getSellerNetAmount: vi.fn(),
  recordOrderEarnings: vi.fn(),
  recordRefundDebit: vi.fn(),
}));
vi.mock("@/modules/ambassadors/index.js", () => ({
  adjustCommissionForRefund: vi.fn(),
  createLatePaymentRefundRequest: vi.fn(),
  createTicketCommissionsForPaidOrders: vi.fn(),
  isCancelledTicketOrder: cancelledMock,
  lockTicketOrderEvents: lockEventsMock,
}));
vi.mock("@/modules/orders", () => ({ queueOrderFulfillment: vi.fn() }));

const { createPayHeroCheckout, settlePayHeroOrders } = await import("@/modules/payments");

function ticketOrder({ id = "order-1", quantity = 1, total = 25, isPaid = false } = {}) {
  return {
    id,
    total,
    isPaid,
    status: isPaid ? "CONFIRMED" : "ORDER_PLACED",
    payheroReference: "provider-ref",
    payheroMerchantReference: "merchant-ref",
    orderItems: [{
      productId: "event-product",
      ticketTierId: "tier-1",
      quantity,
      product: { type: "IN_PERSON_SESSION", event: { id: "event-1", status: "PUBLISHED" } },
    }],
    store: { userId: null },
    refunds: [],
  };
}

function paymentTransaction(orders, { soldCount = 4, capacity = 10 } = {}) {
  return {
    order: {
      findMany: vi.fn().mockResolvedValue(orders),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      update: vi.fn(),
    },
    $queryRaw: vi.fn((strings) => {
      const query = strings.join("");
      if (query.includes('"Product"')) {
        return Promise.resolve([{
          type: "IN_PERSON_SESSION",
          category: "EVENTS",
          isCustomService: false,
          ticketsSold: 0,
          maxCapacity: 20,
        }]);
      }
      return Promise.resolve([{ id: "tier-1", soldCount, capacity }]);
    }),
    eventTicketTier: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    product: { update: vi.fn() },
    vendorBalance: { upsert: vi.fn() },
  };
}

describe("PayHero guest ticket payments", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    lockEventsMock.mockResolvedValue(new Map());
    cancelledMock.mockReturnValue(false);
    getPayHeroStatusMock.mockResolvedValue({
      ExternalReference: "merchant-ref",
      reference: "provider-ref",
      Status: "SUCCESS",
      Amount: 25,
      MpesaReceiptNumber: "receipt-1",
      Phone: "254700000000",
    });
  });

  it("reserves aggregate tier capacity before fulfilling verified payment", async () => {
    const orders = [
      ticketOrder({ id: "order-1", quantity: 2 }),
      ticketOrder({ id: "order-2", quantity: 3 }),
    ];
    getPayHeroStatusMock.mockResolvedValue({
      ExternalReference: "merchant-ref",
      reference: "provider-ref",
      Status: "SUCCESS",
      Amount: 50,
      MpesaReceiptNumber: "receipt-1",
      Phone: "254700000000",
    });
    const tx = paymentTransaction(orders, { soldCount: 4, capacity: 10 });
    prismaMock.order.findMany.mockResolvedValue(orders);
    prismaMock.$transaction.mockImplementation((work) => work(tx));

    const result = await settlePayHeroOrders(["merchant-ref"]);

    expect(result).toMatchObject({ settled: true, orderIds: ["order-1", "order-2"] });
    expect(tx.eventTicketTier.updateMany).toHaveBeenCalledWith({
      where: { id: "tier-1", soldCount: 4 },
      data: { soldCount: { increment: 5 } },
    });
  });

  it("marks a paid order for review instead of overselling a sold-out tier", async () => {
    const orders = [ticketOrder({ quantity: 2 })];
    const tx = paymentTransaction(orders, { soldCount: 9, capacity: 10 });
    prismaMock.order.findMany.mockResolvedValue(orders);
    prismaMock.$transaction.mockImplementation((work) => work(tx));

    const result = await settlePayHeroOrders(["merchant-ref"]);

    expect(result).toMatchObject({ settled: true, capacityExceeded: true });
    expect(tx.eventTicketTier.updateMany).not.toHaveBeenCalled();
    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: "order-1" },
      data: { status: "REQUIRES_REVIEW" },
    });
  });

  it("does not reserve tier inventory again when a verified callback is repeated", async () => {
    const orders = [ticketOrder({ isPaid: true })];
    const tx = paymentTransaction(orders);
    prismaMock.order.findMany.mockResolvedValue(orders);
    prismaMock.$transaction.mockImplementation((work) => work(tx));

    const result = await settlePayHeroOrders(["merchant-ref"]);

    expect(result).toMatchObject({ settled: false, alreadyPaid: true });
    expect(tx.eventTicketTier.updateMany).not.toHaveBeenCalled();
  });

  it("starts one guest payment attempt and reuses it on duplicate requests", async () => {
    const now = new Date();
    let order = {
      ...ticketOrder(),
      payheroReference: null,
      payheroMerchantReference: null,
      paymentMethod: "PAYHERO",
      paymentRedirectUrl: null,
      paymentExpiresAt: null,
      guestCheckout: { name: "Guest Buyer", email: "guest@example.com" },
    };
    const tx = {
      order: {
        findMany: vi.fn().mockImplementation(async () => [{ ...order }]),
        updateMany: vi.fn().mockImplementation(async ({ data }) => {
          order = { ...order, ...data };
          return { count: 1 };
        }),
      },
    };
    prismaMock.order.findMany.mockImplementation(async () => [{ ...order }]);
    prismaMock.order.updateMany.mockImplementation(async ({ data }) => {
      order = { ...order, ...data };
      return { count: 1 };
    });
    prismaMock.$transaction.mockImplementation((work) => work(tx));
    initiatePayHeroMock.mockResolvedValue({ reference: "provider-ref" });

    const input = {
      userId: null,
      guestCheckoutId: "guest-checkout-1",
      orderIds: ["order-1"],
      paymentPhone: "254700000000",
      origin: "https://shop.example",
    };
    const first = await createPayHeroCheckout(input);
    const second = await createPayHeroCheckout(input);

    expect(second).toEqual(first);
    expect(initiatePayHeroMock).toHaveBeenCalledTimes(1);
    expect(initiatePayHeroMock.mock.calls[0][0].reference).toMatch(/^PAYHERO-order-1-\d+$/);
    expect(order.payheroMerchantReference).toBeTruthy();
    expect(order.payheroReference).toBe("provider-ref");
    expect(order.paymentExpiresAt.getTime()).toBeGreaterThan(now.getTime());
  });
});
