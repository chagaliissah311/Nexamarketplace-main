import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { getAdminDashboard } from "@/modules/administration";
import { isDatabaseConnectionError } from "@/modules/operations";
import logger from "@/lib/logger";
const log = logger.child({ route: "/api/admin" });

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) return NextResponse.json({ error: "Unauthorized", isAdmin: false }, { status: 401 });

    const dashboard = await Promise.race([
      getAdminDashboard(),
      new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error("Admin dashboard DB fetch timed out")),
          Number(process.env.ADMIN_DASHBOARD_TIMEOUT_MS || 5000)
        ),
      ),
    ]);

    log.info({ adminId: admin.userId }, "Dashboard stats fetched");
    return NextResponse.json({
      products: dashboard.products,
      orders: dashboard.orders,
      stores: dashboard.stores,
      revenue: dashboard.grossRevenue,
      totalMoneyReceived: dashboard.totalMoneyReceived,
      externalExpenses: dashboard.externalExpenses,
      revenueBreakdown: dashboard.revenueBreakdown,
      platformRevenue: dashboard.platformRevenue,
      allOrders: dashboard.recentOrders,
      contributors: dashboard.contributors,
      kpis: dashboard.kpis,
      revenueSeries: dashboard.revenueSeries,
      ordersByCategory: dashboard.ordersByCategory,
      isAdmin: true,
    });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Admin dashboard error");
    const status = isDatabaseConnectionError(error) || /timeout/i.test(error.message) ? 503 : 500;
    return NextResponse.json(
      { error: status === 503 ? "Database unavailable" : "Internal Server Error", isAdmin: false },
      { status },
    );
  }
}
