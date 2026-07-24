import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { requireAdmin } from "@/lib/adminAuth";
import { findAdminDashboardStats } from "@/services/adminOrder.service";
import { getAdminContributorStats } from "@/services/admin-contributor.service";
import logger from "@/lib/logger";
import prisma from "@/lib/prisma";
const log = logger.child({ route: "/api/admin" });

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) return NextResponse.json({ error: "Unauthorized", isAdmin: false }, { status: 401 });

    const [products, orders, stores, revenue, platformRevenue, recentOrders, contributorStats] = await Promise.all([
      prisma.product.count(),
      prisma.order.count(),
      prisma.store.count(),
      prisma.order.aggregate({ where: { isPaid: true }, _sum: { total: true } }),
      prisma.order.findMany({ take: 20, orderBy: { createdAt: "desc" }, select: { createdAt: true, total: true, id: true } }),
      prisma.order.findMany({ take: 20, orderBy: { createdAt: "desc" }, select: { createdAt: true, total: true, id: true } }),
      getAdminContributorStats(),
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
    return NextResponse.json({ error: "Internal Server Error", isAdmin: false }, { status: 500 });
  }
}
