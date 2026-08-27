import { describe, expect, it, vi, beforeEach } from "vitest";

const accounts = {
  customer: { id: "user_customer_01", name: "Amina Otieno", email: "amina@example.test" },
  vendor: { id: "user_vendor_01", name: "Brian Kiptoo", email: "brian@example.test" },
  admin: { id: "user_admin_01", name: "Nexa Admin", email: "admin@example.test" },
};

const { prisma, auth, checkRateLimit, createPesapalCheckout } = vi.hoisted(() => ({
  prisma: {
    order: { findFirst: vi.fn(), update: vi.fn() },
    store: { findFirst: vi.fn() },
    $transaction: vi.fn(),
  },
  auth: vi.fn(),
  checkRateLimit: vi.fn(),
  createPesapalCheckout: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ default: prisma }));
vi.mock("@clerk/nextjs/server", () => ({ auth }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit }));
vi.mock("@/lib/cache", () => ({ invalidateCacheTag: vi.fn() }));
vi.mock("@/services/notification.service", () => ({ notifyRentalBookingDecided: vi.fn() }));
vi.mock("@/services/pesapal-checkout.service", () => ({ createPesapalCheckout }));

import { POST as startCustomerPayment } from "@/app/api/orders/[orderId]/pay/route.js";
import { PATCH as updateVendorOrder } from "@/app/api/store/orders/route.js";
import { updateOrderStatus } from "@/services/adminOrder.service.js";

describe("role journeys", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkRateLimit.mockResolvedValue({ allowed: true });
  });

  it("lets an authenticated customer retry payment only for their own order", async () => {
    auth.mockResolvedValue({ userId: accounts.customer.id });
    prisma.order.findFirst.mockResolvedValue({
      id: "order_rental_01",
      total: 8500,
      isPaid: false,
      status: "VIEWING_COMPLETED",
      paymentMethod: "PESAPAL",
      paymentPhone: "254712345678",
      mpesaPhone: null,
      orderItems: [{ product: { category: "KENYAN_RENTAL_HOUSES" } }],
    });
    prisma.order.update.mockResolvedValue({ id: "order_rental_01" });
    createPesapalCheckout.mockResolvedValue({ redirectUrl: "https://pay.pesapal.com/checkout", trackingId: "tracking_01" });

    const response = await startCustomerPayment(
      new Request("http://localhost/api/orders/order_rental_01/pay", { method: "POST", body: JSON.stringify({}) }),
      { params: { orderId: "order_rental_01" } },
    );

    expect(response.status).toBe(200);
    expect(prisma.order.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "order_rental_01", userId: accounts.customer.id } }));
    expect(createPesapalCheckout).toHaveBeenCalledWith(expect.objectContaining({
      userId: accounts.customer.id,
      orderIds: ["order_rental_01"],
    }));
  });

  it("lets a vendor transition only an order belonging to their store", async () => {
    auth.mockResolvedValue({ userId: accounts.vendor.id });
    prisma.store.findFirst.mockResolvedValue({ id: "store_vendor_01", userId: accounts.vendor.id });
    const tx = {
      order: {
        findFirst: vi.fn().mockResolvedValue({ id: "order_viewing_01", status: "BOOKING_REQUESTED", mpesaPhone: "254712345678", orderItems: [] }),
        update: vi.fn().mockResolvedValue({ id: "order_viewing_01", status: "VIEWING_SCHEDULED" }),
      },
      bookingSlot: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    };
    prisma.$transaction.mockImplementation((callback) => callback(tx));

    const response = await updateVendorOrder(
      new Request("http://localhost/api/store/orders", { method: "PATCH", body: JSON.stringify({ orderId: "order_viewing_01", status: "VIEWING_SCHEDULED" }) }),
    );

    expect(response.status).toBe(200);
    expect(tx.order.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "order_viewing_01", storeId: "store_vendor_01" } }));
    expect(tx.order.update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: "VIEWING_SCHEDULED" } }));
  });

  it("allows an admin to use real OrderStatus values and rejects legacy PENDING", async () => {
    prisma.order.update.mockResolvedValue({ id: "order_admin_01", status: "ORDER_PLACED" });

    await expect(updateOrderStatus("order_admin_01", "ORDER_PLACED")).resolves.toEqual({ id: "order_admin_01", status: "ORDER_PLACED" });
    await expect(updateOrderStatus("order_admin_01", "PENDING")).rejects.toThrow("Invalid status");
  });
});
