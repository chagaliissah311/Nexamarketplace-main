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
vi.mock("@/modules/ambassadors/index.js", () => ({
  resolveAmbassadorAttribution: mocks.resolveAttribution,
}));
vi.mock("@/modules/contestants", () => ({
  resolveContestantAttribution: mocks.resolveContestantAttribution,
}));

import { placeOrder } from "@/modules/orders/index.js";

describe("ambassador ticket checkout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.prisma.coupon.findUnique.mockResolvedValue(null);
    mocks.prisma.product.findMany.mockResolvedValue([{
      id: "event-product",
      price: 100,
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
        ticketTiers: [
          { id: "tier-regular", name: "Regular", price: 100, isActive: true },
          { id: "tier-vip", name: "VIP", price: 200, isActive: true },
        ],
      },
    }]);
    mocks.prisma.user.findUnique.mockResolvedValue({
      role: "BUYER",
      email: "buyer@example.com",
      phoneNumber: "0712345678",
    });
    mocks.prisma.store.findMany.mockResolvedValue([{ id: "store-1", userId: "organizer-1" }]);
    mocks.prisma.order.create.mockImplementation(({ data }) => Promise.resolve({
      id: `order-${mocks.prisma.order.create.mock.calls.length}`,
      orderItems: data.orderItems.create,
    }));
    mocks.prisma.user.update.mockResolvedValue({});
    mocks.prisma.$transaction.mockImplementation((actions) => Promise.all(actions));
    mocks.resolveAttribution.mockResolvedValue({
      ambassadorId: "ambassador-1",
      referralCode: "SARAH10",
      source: "PROMO_CODE",
      commissionRate: 10,
      discountPercent: 0,
    });
    mocks.resolveContestantAttribution.mockResolvedValue(null);
  });

  it("stores each ticket tier as a separate order within the same checkout", async () => {
    await placeOrder("buyer-1", {
      items: [
        { productId: "event-product", quantity: 1, ticketTierId: "tier-regular", attendeeData: { name: "Buyer", email: "buyer@example.com", phone: "0712345678" } },
        { productId: "event-product", quantity: 2, ticketTierId: "tier-vip", attendeeData: { name: "Buyer", email: "buyer@example.com", phone: "0712345678" } },
      ],
      paymentMethod: "MPESA",
      checkoutRequestId: "checkout-1",
      ambassadorPromoCode: "SARAH10",
      referralTokens: ["signed-referral-token"],
    });

    const orderCreates = mocks.prisma.order.create.mock.calls.map(([call]) => call.data);
    expect(orderCreates).toHaveLength(2);
    expect(orderCreates.map((order) => order.orderItems.create[0].ticketTierId)).toEqual(["tier-regular", "tier-vip"]);
    expect(orderCreates.map((order) => order.checkoutRequestId)).toEqual(["checkout-1", "checkout-1"]);
    expect(orderCreates.map((order) => order.ambassadorId)).toEqual(["ambassador-1", "ambassador-1"]);
    expect(orderCreates.map((order) => order.attributionSource)).toEqual(["PROMO_CODE", "PROMO_CODE"]);
    expect(mocks.resolveAttribution).toHaveBeenCalledTimes(1);
  });

  it("stores contestant attribution without changing ticket price or creating ambassador credit", async () => {
    mocks.resolveAttribution.mockResolvedValue(null);
    mocks.resolveContestantAttribution.mockResolvedValue({
      id: "contestant-1",
      referralCode: "TALENT-AMINA-1234ABCD",
    });

    await placeOrder("buyer-1", {
      items: [{ productId: "event-product", quantity: 1, ticketTierId: "tier-regular", attendeeData: { name: "Buyer", email: "buyer@example.com", phone: "0712345678" } }],
      paymentMethod: "MPESA",
      contestantReferralTokens: ["signed-contestant-token"],
    });

    const order = mocks.prisma.order.create.mock.calls[0][0].data;
    expect(order.eventContestantId).toBe("contestant-1");
    expect(order.contestantReferralCodeUsed).toBe("TALENT-AMINA-1234ABCD");
    expect(order.ambassadorId).toBeUndefined();
    expect(order.total).toBe(100);
    expect(mocks.resolveContestantAttribution).toHaveBeenCalledWith({
      eventId: "event-1",
      referralTokens: ["signed-contestant-token"],
    });
    expect(mocks.resolveAttribution).toHaveBeenCalledTimes(1);
  });

  it("keeps contestant tracking alongside a valid ambassador discount", async () => {
    mocks.resolveContestantAttribution.mockResolvedValue({
      id: "contestant-1",
      referralCode: "TALENT-AMINA-1234ABCD",
    });
    mocks.resolveAttribution.mockResolvedValue({
      ambassadorId: "ambassador-1",
      referralCode: "SARAH10",
      source: "PROMO_CODE",
      commissionRate: 10,
      discountPercent: 10,
    });

    await placeOrder("buyer-1", {
      items: [{ productId: "event-product", quantity: 1, ticketTierId: "tier-regular", attendeeData: { name: "Buyer", email: "buyer@example.com", phone: "0712345678" } }],
      paymentMethod: "MPESA",
      ambassadorPromoCode: "SARAH10",
      contestantReferralTokens: ["signed-contestant-token"],
    });

    const order = mocks.prisma.order.create.mock.calls[0][0].data;
    expect(order.eventContestantId).toBe("contestant-1");
    expect(order.ambassadorId).toBe("ambassador-1");
    expect(order.total).toBe(90);
  });
});
