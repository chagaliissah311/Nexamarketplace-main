import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ readAdminDashboard: vi.fn(), readPlatformAnalytics: vi.fn() }));

vi.mock("@/modules/administration/administration.repository.js", () => ({
  checkAdministrationDatabase: vi.fn(),
  checkAdministrationSchema: vi.fn(),
  findAdministrationRole: vi.fn(),
  findAdministrationUser: vi.fn(),
  insertAdministrationAuditLog: vi.fn(),
  listAdministrationAuditLogs: vi.fn(),
  listAdministrationUsers: vi.fn(),
  queryAdministrationAuditLogs: vi.fn(),
  readActionQueue: vi.fn(),
  readAdminDashboard: mocks.readAdminDashboard,
  readPlatformAnalytics: mocks.readPlatformAnalytics,
  searchAdministration: vi.fn(),
  setAdministrationUserRole: vi.fn(),
  upsertAdministrationUser: vi.fn(),
}));

vi.mock("@/lib/logger", () => ({ default: { child: vi.fn(() => ({ error: vi.fn() })) } }));
vi.mock("@/lib/prisma", () => ({ getPoolStats: vi.fn(() => ({})) }));

import { getAdminDashboard, getPlatformAnalytics } from "@/modules/administration";

describe("admin dashboard payment aggregation", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("includes completed service booking payments in paid revenue and its daily trend", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-28T12:00:00.000Z"));
    mocks.readAdminDashboard.mockResolvedValue({
      products: 0,
      orders: 2,
      stores: 0,
      grossRevenue: 150,
      serviceBookingRevenue: 450,
      serviceBookings: 3,
      recentOrders: [],
      periodOrders: [
        { createdAt: new Date("2026-09-20T12:00:00.000Z"), total: 100, isPaid: true, userId: "buyer-1" },
        { createdAt: new Date("2026-08-20T12:00:00.000Z"), total: 50, isPaid: true, userId: "buyer-2" },
      ],
      periodServiceBookings: [
        { createdAt: new Date("2026-09-20T12:00:00.000Z") },
        { createdAt: new Date("2026-09-21T12:00:00.000Z") },
        { createdAt: new Date("2026-08-20T12:00:00.000Z") },
      ],
      periodServiceBookingPayments: [
        { amount: 300, paidAt: new Date("2026-09-22T12:00:00.000Z") },
        { amount: 150, paidAt: new Date("2026-08-22T12:00:00.000Z") },
      ],
      categoryItems: [],
      contributors: {},
    });

    const dashboard = await getAdminDashboard();

    expect(dashboard.kpis.totalRevenue.value).toBe(400);
    expect(dashboard.kpis.totalRevenue.change).toBe(100);
    expect(dashboard.kpis.serviceBookings.value).toBe(2);
    expect(dashboard.kpis.serviceBookings.change).toBe(100);
    expect(dashboard.revenueSeries.reduce((sum, day) => sum + day.revenue, 0)).toBe(400);
  });

  it("includes service bookings in total platform revenue channels", async () => {
    mocks.readPlatformAnalytics.mockResolvedValue({
      marketplaceRevenue: 1000,
      ticketRevenue: 250,
      voteRevenue: 5000,
      serviceBookingRevenue: 750,
      dailyOrders: [],
    });

    const analytics = await getPlatformAnalytics();

    expect(analytics.totalRevenue).toBe(2050);
  });
});