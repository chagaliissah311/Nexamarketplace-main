import prisma from "@/lib/prisma"
import { getAuth } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"

export async function GET(request) {
    try {
        const { userId, sessionClaims } = getAuth(request)

        if (!userId) {
            return NextResponse.json({ error: "Unauthorized", isAdmin: false }, { status: 401 })
        }

        const publicMetadata = sessionClaims && sessionClaims.publicMetadata ? sessionClaims.publicMetadata : {}
        const clerkRole = publicMetadata.role && typeof publicMetadata.role === 'string' ? publicMetadata.role.toUpperCase() : null
        const hasClerkAdminRole = clerkRole === "ADMIN"

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { role: true, id: true, email: true }
        }).catch(() => null)

        if (!user && !hasClerkAdminRole) {
            return NextResponse.json({ error: "Forbidden", isAdmin: false }, { status: 403 })
        }

        if (!user && hasClerkAdminRole) {
            try {
                const createdUser = await prisma.user.create({
                    data: {
                        id: userId,
                        email: "",
                        name: "Admin",
                        image: "",
                        role: "ADMIN"
                    },
                    select: { role: true }
                })
                user = createdUser
            } catch (e) {
                return NextResponse.json({ error: "Forbidden", isAdmin: false }, { status: 403 })
            }
        }

        const dbAdminStatus = user?.role === "ADMIN"
        const finalAdminStatus = hasClerkAdminRole || dbAdminStatus

        if (!finalAdminStatus) {
            return NextResponse.json({ error: "Forbidden", isAdmin: false }, { status: 403 })
        }

        const [products, orders, stores] = await Promise.all([
            prisma.product.count(),
            prisma.order.count(),
            prisma.store.count()
        ]).catch(() => [0, 0, 0])

        const allOrders = await prisma.order.findMany({
            take: 20,
            orderBy: { createdAt: "desc" },
            select: { createdAt: true, total: true, id: true }
        }).catch(() => [])

        const revenueResult = await prisma.order.aggregate({ _sum: { total: true } }).catch(() => ({ _sum: { total: 0 } }))
        const revenue = revenueResult._sum.total || 0

        return NextResponse.json({
            products,
            orders,
            stores,
            revenue,
            allOrders,
            isAdmin: true
        }, { status: 200 })
    } catch (error) {
        console.error("Admin dashboard error:", error)
        return NextResponse.json({ error: "Internal Server Error", isAdmin: false }, { status: 500 })
    }
}