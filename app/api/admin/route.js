import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";

export async function GET(request) {
  try {
    // Ensure requireAdmin never throws raw errors
    const authResult = await requireAdmin(request).catch(err => {
      console.error("requireAdmin error:", err);
      return { authorized: false, reason: "Auth check failed" };
    });

    if (!authResult.authorized) {
      return NextResponse.json(
        { error: authResult.reason, isAdmin: false },
        { status: 401 }
      );
    }

    // Safe Prisma queries with fallbacks
    const [products, orders, stores] = await Promise.all([
      prisma.product.count().catch(() => 0),
      prisma.order.count().catch(() => 0),
      prisma.store.count().catch(() => 0)
    ]);

    const allOrders = await prisma.order.findMany({
      take: 20,
      orderBy: { createdAt: "desc" },
      select: { createdAt: true, total: true, id: true }
    }).catch(() => []);

    const revenueResult = await prisma.order.aggregate({
      _sum: { total: true }
    }).catch(() => ({ _sum: { total: 0 } }));

    const revenue = revenueResult._sum.total || 0;

    // Always return JSON
    return NextResponse.json(
      {
        products,
        orders,
        stores,
        revenue,
        allOrders,
        isAdmin: true
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Admin dashboard error:", error);
    return NextResponse.json(
      { error: "Internal Server Error", isAdmin: false },
      { status: 500 }
    );
  }
}
