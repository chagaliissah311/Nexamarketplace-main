import { describe, expect, it } from "vitest";
import { buildStoreDashboard } from "../../modules/stores/stores.service.js";

describe("store dashboard", () => {
  it("separates earnings and summarizes catalogue activity", () => {
    const products = [
      { id: "p1", category: "MUSIC", ticketsSold: 4 },
      { id: "p2", category: "MUSIC", ticketsSold: 9 },
    ];
    const orders = [
      { total: 500, isPaid: true, status: "CONFIRMED", createdAt: "2026-08-27T00:00:00Z" },
      { total: 300, isPaid: false, status: "CANCELLED", createdAt: "2026-08-01T00:00:00Z" },
    ];
    const dashboard = buildStoreDashboard(products, orders, [{ rating: 4 }, { rating: 5 }], new Date("2026-08-28T00:00:00Z"));

    expect(dashboard.totalEarnings).toBe(500);
    expect(dashboard.pendingEarnings).toBe(300);
    expect(dashboard.averageRating).toBe(4.5);
    expect(dashboard.categoryBreakdown).toEqual([{ name: "MUSIC", count: 2 }]);
    expect(dashboard.topProducts[0].id).toBe("p2");
    expect(dashboard.recentOrders).toHaveLength(1);
  });
});
