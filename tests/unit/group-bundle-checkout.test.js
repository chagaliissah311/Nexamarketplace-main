import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  prisma: {
    coupon: { findUnique: vi.fn() },
    order: { findFirst: vi.fn(), create: vi.fn() },
    product: { findMany: vi.fn() },
    user: { findUnique: vi.fn(), update: vi.fn() },
    store: { findMany: vi.fn() },
    $transaction: vi.fn(),
  },
  resolveAttribution: vi.fn(),
  resolveContestantAttribution: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ default: mocks.prisma }));
vi.mock("@/lib/paymentProviderAvailability", () => ({ isPaymentProviderEnabled: () => true }));
vi.mock("@/modules/entertainment/index.js", () => ({ createPurchaseEntitlements: vi.fn() }));
vi.mock("@/modules/ambassadors/index.js", () => ({ resolveAmbassadorAttribution: mocks.resolveAttribution }));
vi.mock("@/modules/contestants", () => ({ resolveContestantAttribution: mocks.resolveContestantAttribution }));

import { placeOrder } from "@/modules/orders/checkout.service.js";

const bundleTier = (overrides = {}) => ({
  id: "bundle-tier",
  eventId: "event-1",
  name: "Group Bundle - Buy 4 Get 1 Free",
  price: 4000,
  capacity: 100,
  soldCount: 0,
  isActive: true,
  isGroupBundle: true,
  bundlePaidPasses: 4,
  bundleIssuedPasses: 5,
  bundleMaxPerOrder: 5,
  ...overrides,
});

function item(quantity, overrides = {}) {
  return {
    productId: "event-product",
    quantity,
    ticketTierId: "bundle-tier",
    price: 0.01,
    issuedQuantity: 1,
    isBundleFreePass: true,
    attendeeData: { name: "Buyer", email: "buyer@example.com", phone: "0712345678" },
    ...overrides,
  };
}

function eventProduct(tier = bundleTier()) {
  return {
    id: "event-product",
    price: 1000,
    type: "IN_PERSON_SESSION",
    isCustomService: false,
    maxCapacity: 100,
    name: "Festival",
    storeId: "store-1",
    ticketsSold: 0,
    event: {
      id: "event-1",
      status: "PUBLISHED",
      ticketingEnabled: true,
      ambassadorDiscountRate: 0,
      startsAt: new Date("2030-01-01"),
      ticketTiers: [tier],
    },
  };
}

describe("group bundle order creation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.prisma.coupon.findUnique.mockResolvedValue(null);
    mocks.prisma.product.findMany.mockResolvedValue([eventProduct()]);
    mocks.prisma.user.findUnique.mockResolvedValue({ role: "BUYER", email: "buyer@example.com", phoneNumber: "0712345678" });
    mocks.prisma.store.findMany.mockResolvedValue([{ id: "store-1", userId: "organizer-1" }]);
    mocks.prisma.order.create.mockImplementation(({ data }) => Promise.resolve({ id: "order-1", orderItems: data.orderItems.create }));
    mocks.prisma.user.update.mockResolvedValue({});
    mocks.prisma.$transaction.mockImplementation((actions) => Promise.all(actions));
    mocks.resolveAttribution.mockResolvedValue(null);
    mocks.resolveContestantAttribution.mockResolvedValue(null);
  });

  it("uses the server tier price and persists one canonical payment record per bundle", async () => {
    await placeOrder("buyer-1", {
      items: [item(2)],
      paymentMethod: "MPESA",
      checkoutRequestId: "checkout-1",
    });

    const order = mocks.prisma.order.create.mock.calls[0][0].data;
    const orderItem = order.orderItems.create[0];
    expect(order.total).toBe(8000);
    expect(orderItem.price).toBe(4000);
    expect(orderItem.quantity).toBe(2);
    expect(orderItem.bundles.create).toHaveLength(2);
    expect(orderItem.bundles.create.map((bundle) => Number(bundle.paidAmountCents))).toEqual([400000, 400000]);
    expect(orderItem.bundles.create[0].bundleGroupId).not.toBe(orderItem.bundles.create[1].bundleGroupId);
  });

  it("rejects six duplicate same-tier bundles after aggregation", async () => {
    await expect(placeOrder("buyer-1", {
      items: [item(3), item(3)],
      paymentMethod: "MPESA",
    })).rejects.toThrow("GROUP_BUNDLE_LIMIT_EXCEEDED");
    expect(mocks.prisma.order.create).not.toHaveBeenCalled();
  });

  it("rejects an inactive bundle tier", async () => {
    mocks.prisma.product.findMany.mockResolvedValue([eventProduct(bundleTier({ isActive: false }))]);
    await expect(placeOrder("buyer-1", {
      items: [item(1)],
      paymentMethod: "MPESA",
    })).rejects.toThrow(/Ticket tier is unavailable/);
  });

  it("rejects a tier attached to a different event", async () => {
    mocks.prisma.product.findMany.mockResolvedValue([eventProduct(bundleTier({ eventId: "event-other" }))]);
    await expect(placeOrder("buyer-1", {
      items: [item(1)],
      paymentMethod: "MPESA",
    })).rejects.toThrow(/Ticket tier is unavailable/);
  });

  it("checks capacity using five admissions per bundle", async () => {
    mocks.prisma.product.findMany.mockResolvedValue([eventProduct(bundleTier({ capacity: 24 }))]);

    await expect(placeOrder("buyer-1", {
      items: [item(5)],
      paymentMethod: "MPESA",
    })).rejects.toThrow(/Not enough .* admissions/);
    expect(mocks.prisma.order.create).not.toHaveBeenCalled();
  });

  it("rejects coupon stacking for a bundle", async () => {
    mocks.prisma.coupon.findUnique.mockResolvedValue({ code: "TENOFF", description: "10%", discount: 10, expiresAt: new Date("2030-01-01") });
    await expect(placeOrder("buyer-1", {
      items: [item(1)],
      paymentMethod: "MPESA",
      couponCode: "TENOFF",
    })).rejects.toThrow("GROUP_BUNDLE_DISCOUNT_NOT_ALLOWED");
  });

  it("accepts ambassador attribution on bundles at 10% without discounting the bundle price", async () => {
    mocks.resolveAttribution.mockResolvedValue({
      ambassadorId: "ambassador-1",
      referralCode: "SARAH10",
      source: "PROMO_CODE",
      commissionRate: 4,
      discountPercent: 15,
    });

    await placeOrder("buyer-1", {
      items: [item(1)],
      paymentMethod: "MPESA",
      ambassadorPromoCode: "SARAH10",
    });

    const order = mocks.prisma.order.create.mock.calls[0][0].data;
    expect(order.ambassadorId).toBe("ambassador-1");
    expect(order.commissionRateSnapshot).toBe(10);
    expect(order.total).toBe(4000);
    expect(order.orderItems.create[0].bundles.create).toHaveLength(1);
    expect(order.orderItems.create[0].bundles.create[0].paidAmountCents).toBe(400000n);
  });
});
