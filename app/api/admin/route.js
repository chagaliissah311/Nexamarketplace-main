import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { requireAdmin } from "@/lib/adminAuth";
import { findAdminDashboardStats } from "@/services/adminOrder.service";
import { getAdminContributorStats } from "@/services/admin-contributor.service";
import { isDbConnectionError } from "@/lib/prisma";
import logger from "@/lib/logger";
import prisma from "@/lib/prisma";
const log = logger.child({ route: "/api/admin" });

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) return NextResponse.json({ error: "Unauthorized", isAdmin: false }, { status: 401 });

    const statsPromise = Promise.all([
      prisma.product.count(),
      prisma.order.count(),
      prisma.store.count(),
      prisma.order.aggregate({ where: { isPaid: true }, _sum: { total: true } }),
      prisma.order.findMany({ take: 20, orderBy: { createdAt: "desc" }, select: { createdAt: true, total: true, id: true } }),
      prisma.order.findMany({ take: 20, orderBy: { createdAt: "desc" }, select: { createdAt: true, total: true, id: true } }),
      getAdminContributorStats(),
    ]);

    const [products, orders, stores, revenue, platformRevenue, recentOrders, contributorStats] = await Promise.race([
      statsPromise,
      new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error("Admin dashboard DB fetch timed out")),
          Number(process.env.ADMIN_DASHBOARD_TIMEOUT_MS || 5000)
        ),
      ),
    ]);

    const grossRevenue = revenue._sum.total || 0;
    const platformRevenueCalc = Math.round(grossRevenue * 0.10 * 100) / 100;

    log.info({ adminId: admin.userId }, "Dashboard stats fetched");
    return NextResponse.json({
      products, orders, stores,
      revenue: grossRevenue,
      platformRevenue: platformRevenueCalc,
      allOrders: recentOrders,
      contributors: contributorStats,
      isAdmin: true,
    });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Admin dashboard error");
    const status = isDbConnectionError(error) || /timeout/i.test(error.message) ? 503 : 500;
    return NextResponse.json(
      { error: status === 503 ? "Database unavailable" : "Internal Server Error", isAdmin: false },
      { status },
    );
  }
}
