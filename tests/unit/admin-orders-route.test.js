import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  checkRateLimit: vi.fn(),
  findAdminOrders: vi.fn(),
  findAdminServiceBookings: vi.fn(),
  updateOrderStatus: vi.fn(),
  info: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/lib/adminAuth", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("@/lib/redisRateLimiter", () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock("@/modules/orders", () => ({
  findAdminOrders: mocks.findAdminOrders,
  findAdminServiceBookings: mocks.findAdminServiceBookings,
  updateOrderStatus: mocks.updateOrderStatus,
}));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ info: mocks.info, error: mocks.error }) } }));
vi.mock("@/lib/sanitize", () => ({ sanitizeErrorMessage: (error) => error.message }));

import { GET } from "@/app/api/admin/orders/route.js";

function request(cursor, ticketOnly = false) {
  const url = new URL("https://nexa.example/api/admin/orders");
  url.searchParams.set("limit", "1");
  if (cursor) url.searchParams.set("cursor", cursor);
  if (ticketOnly) url.searchParams.set("ticketOnly", "true");
  return new Request(url);
}

describe("admin orders route pagination", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAdmin.mockResolvedValue({ authorized: true, userId: "admin-1" });
    mocks.checkRateLimit.mockResolvedValue({ allowed: true });
    mocks.findAdminOrders.mockResolvedValue({
      orders: [{ id: "order-1", createdAt: "2026-10-30T08:00:00.000Z" }],
      nextCursor: "order-1",
      hasMore: true,
    });
    mocks.findAdminServiceBookings.mockResolvedValue({
      bookings: [{ id: "booking-1", createdAt: "2026-10-30T07:00:00.000Z" }],
      nextCursor: null,
      hasMore: false,
    });
  });

  it("uses independent cursors for orders and service bookings", async () => {
    const firstResponse = await GET(request());
    const firstPage = await firstResponse.json();
    const cursor = JSON.parse(Buffer.from(firstPage.nextCursor, "base64url").toString("utf8"));

    expect(firstPage.orders.map(({ id }) => id)).toEqual(["order-1", "booking-1"]);
    expect(cursor).toEqual({
      orderCursor: "order-1",
      bookingCursor: null,
      ordersDone: false,
      bookingsDone: true,
    });

    mocks.findAdminOrders.mockResolvedValue({
      orders: [{ id: "order-2", createdAt: "2026-10-29T08:00:00.000Z" }],
      nextCursor: null,
      hasMore: false,
    });
    const secondResponse = await GET(request(firstPage.nextCursor));

    expect(secondResponse.status).toBe(200);
    expect(mocks.findAdminOrders).toHaveBeenLastCalledWith({ cursor: "order-1", take: 1, where: {} });
    expect(mocks.findAdminServiceBookings).toHaveBeenCalledTimes(1);
    expect((await secondResponse.json()).orders.map(({ id }) => id)).toEqual(["order-2"]);
  });

  it("rejects malformed pagination cursors", async () => {
    const response = await GET(request("not-a-valid-cursor"));

    expect(response.status).toBe(400);
    expect(mocks.findAdminOrders).not.toHaveBeenCalled();
    expect(mocks.findAdminServiceBookings).not.toHaveBeenCalled();
  });

  it("can return ticket orders without mixing in other records", async () => {
    const response = await GET(request(null, true));

    expect(response.status).toBe(200);
    expect(mocks.findAdminOrders).toHaveBeenCalledWith({
      cursor: null,
      take: 1,
      where: {
        orderItems: {
          some: {
            product: { type: { in: ["IN_PERSON_SESSION", "LIVE_STREAM_EVENT"] } },
          },
        },
      },
    });
    expect(mocks.findAdminServiceBookings).not.toHaveBeenCalled();
    expect((await response.json()).orders.map(({ id }) => id)).toEqual(["order-1"]);
  });
});
