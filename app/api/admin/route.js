import prisma from "@/lib/prisma";
import { getAuth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { dummyAdminDashboardData } from "@/assets/assets";

export async function GET(request) {
    try {
        const { userId } = getAuth(request)

        if (!userId) {
            return NextResponse.json({ error: "Unauthorized", isAdmin: false }, { status: 401 });
        }

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { role: true }
        });

        const [products, orders, stores] = await Promise.all([
            prisma.product.count(),
            prisma.order.count(),
            prisma.store.count()
        ]);

        const allOrders = await prisma.order.findMany({
            take: 20,
            orderBy: { createdAt: "desc" },
            select: { createdAt: true, total: true }
        });

        const revenue = await prisma.order.aggregate({
            _sum: { total: true }
        });

        return NextResponse.json({
            products,
            orders,
            stores,
            revenue: revenue._sum.total || 0,
            allOrders,
            isAdmin: user?.role === "ADMIN"
        }, { status: 200 });
    } catch (error) {
        console.error("Admin dashboard error:", error);
        return NextResponse.json({ 
            products: dummyAdminDashboardData.products,
            orders: dummyAdminDashboardData.orders,
            stores: dummyAdminDashboardData.stores,
            revenue: dummyAdminDashboardData.revenue,
            allOrders: dummyAdminDashboardData.allOrders,
            isAdmin: false
        }, { status: 200 });
    }
}