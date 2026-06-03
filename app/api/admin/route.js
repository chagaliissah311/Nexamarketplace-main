import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";

export async function GET(request) {
    const authResult = await requireAdmin(request);
    if (!authResult.authorized) {
        return NextResponse.json({ error: authResult.reason, isAdmin: false }, { status: 401 });
    }

    try {
        const [products, orders, stores] = await Promise.all([
            prisma.product.count(),
            prisma.order.count(),
            prisma.store.count()
        ]).catch(() => [0, 0, 0]);

        const allOrders = await prisma.order.findMany({
            take: 20,
            orderBy: { createdAt: "desc" },
            select: { createdAt: true, total: true, id: true }
        }).catch(() => []);

        const revenueResult = await prisma.order.aggregate({ _sum: { total: true } }).catch(() => ({ _sum: { total: 0 } }));
        const revenue = revenueResult._sum.total || 0;

        return NextResponse.json({
            products,
            orders,
            stores,
            revenue,
            allOrders,
            isAdmin: true
        }, { status: 200 });
    } catch (error) {
        console.error("Admin dashboard error:", error);
        return NextResponse.json({ error: "Internal Server Error", isAdmin: false }, { status: 500 });
    }
}