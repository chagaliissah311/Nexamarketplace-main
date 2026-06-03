import prisma from "@/lib/prisma";
import { getAuth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export async function GET(request) {
    try {
        const { userId } = getAuth(request)

        if (!userId) {
            return NextResponse.json({ error: "Unauthorized", isAdmin: false }, { status: 401 });
        }

        // Check database role
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { role: true }
        }).catch(() => null);

        const finalAdminStatus = user?.role === "ADMIN"

        const [products, orders, stores] = await Promise.all([
            prisma.product.count(),
            prisma.order.count(),
            prisma.store.count()
        ]).catch(() => [0, 0, 0]);

        let allOrders = [];
        try {
            allOrders = await prisma.order.findMany({
                take: 20,
                orderBy: { createdAt: "desc" },
                select: { createdAt: true, total: true }
            }).catch(() => []);
        } catch {}

        let revenue = 0;
        try {
            const rev = await prisma.order.aggregate({ _sum: { total: true } });
            revenue = rev._sum.total || 0;
        } catch {}

        return NextResponse.json({
            products,
            orders,
            stores,
            revenue,
            allOrders,
            isAdmin: finalAdminStatus
        }, { status: 200 });
    } catch (error) {
        console.error("Admin dashboard error:", error);
        return NextResponse.json({ 
            orders: 0,
            stores: 0,
            products: 0,
            revenue: 0,
            allOrders: [],
            isAdmin: false
        }, { status: 200 });
    }
}