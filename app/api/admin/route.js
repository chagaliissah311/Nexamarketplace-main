import prisma from "@/lib/prisma";
import { getAuth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { dummyAdminDashboardData } from "@/assets/assets";

export async function GET(request) {
    const { userId, sessionClaims } = getAuth(request)

    if (!userId) {
        return NextResponse.json({ error: "Unauthorized", isAdmin: false }, { status: 401 });
    }

    // Check Clerk public metadata for admin role
    const publicMetadata = sessionClaims?.publicMetadata as Record<string, unknown> | undefined;
    const clerkRole = typeof publicMetadata?.role === 'string' ? publicMetadata.role.toUpperCase() : null;

    // Check database role as fallback
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { role: true }
    }).catch(() => null);

    const isAdmin = clerkRole === "ADMIN" || user?.role === "ADMIN"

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
        isAdmin
    }, { status: 200 });
}