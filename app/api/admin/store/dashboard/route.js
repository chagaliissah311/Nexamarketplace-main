import { NextResponse } from "next/server"
import { auth, currentUser } from "@clerk/nextjs/server"
import prisma from "@/lib/prisma"
import logger from '@/lib/logger'

const log = logger.child({ route: '/api/admin/store/dashboard' })

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { userId } = await auth()
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    // Get store for this user
    const store = await prisma.store.findUnique({
      where: { userId },
      include: {
        products: { select: { id: true, name: true, category: true, price: true, ticketsSold: true, images: true } },
        orders: {
          include: {
            orderItems: { select: { productId: true, quantity: true, price: true } },
            user: { select: { name: true, email: true, image: true } }
          }
        }
      }
    })

    if (!store) return NextResponse.json({ error: "Store not found" }, { status: 404 })

    const orders = store.orders
    const products = store.products

    // Calculations
    const totalProducts = products.length
    const totalOrders = orders.length
    const totalEarnings = orders.reduce((sum, o) => sum + (o.isPaid ? o.total : 0), 0)
    const pendingEarnings = orders.reduce((sum, o) => sum + (!o.isPaid ? o.total : 0), 0)
    const confirmedOrders = orders.filter(o => o.status === "CONFIRMED").length
    const cancelledOrders = orders.filter(o => o.status === "CANCELLED").length

    // Ratings
    const productIds = products.map(p => p.id)
    const ratings = await prisma.rating.findMany({
      where: { productId: { in: productIds } },
      include: { user: { select: { name: true, image: true } }, product: { select: { name: true } } }
    })
    const avgRating = ratings.length ? ratings.reduce((sum, r) => sum + r.rating, 0) / ratings.length : 0

    // Category breakdown
    const categoryCount = {}
    products.forEach(p => { categoryCount[p.category] = (categoryCount[p.category] || 0) + 1 })
    const categoryBreakdown = Object.entries(categoryCount).map(([name, count]) => ({ name, count }))

    // Top products by ticketsSold
    const topProducts = [...products].sort((a, b) => (b.ticketsSold || 0) - (a.ticketsSold || 0)).slice(0, 5)

    // Recent order stats by day for chart (last 7 days)
    const sevenDaysAgo = new Date()
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
    const recentOrders = orders
      .filter(o => new Date(o.createdAt) >= sevenDaysAgo)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 20)

    return NextResponse.json({
      totalProducts,
      totalEarnings,
      pendingEarnings,
      totalOrders,
      confirmedOrders,
      cancelledOrders,
      averageRating: Math.round(avgRating * 10) / 10,
      ratingsCount: ratings.length,
      recentOrders,
      topProducts,
      categoryBreakdown
    })
  } catch (error) {
    log.error({ err: error }, 'Store dashboard fetch failed')
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
  }
}