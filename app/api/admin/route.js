import prisma from "@/lib/prisma";
import { getAuth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export async function GET(request) {
  try {
    const { userId } = getAuth(request);

    if (!userId) {
      return NextResponse.json(
        { error: "Not signed in", isAdmin: false },
        { status: 401 }
      );
    }

    const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase();
    if (!adminEmail) {
      return NextResponse.json({ isAdmin: false }, { status: 200 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });

    const isAdmin = !!user?.email && user.email.toLowerCase() === adminEmail;

    if (!isAdmin) {
      return NextResponse.json({ isAdmin: false }, { status: 200 });
    }

    const [stats, recentOrders] = await Promise.all([
      prisma.$transaction([
        prisma.product.count(),
        prisma.order.count(),
        prisma.store.count(),
        prisma.order.aggregate({ _sum: { total: true } }),
      ]),
      prisma.order.findMany({
        take: 20,
        orderBy: { createdAt: "desc" },
        select: { createdAt: true, total: true, id: true },
      }),
    ]);

    return NextResponse.json({
      products: stats[0].count,
      orders: stats[1].count,
      stores: stats[2].count,
      revenue: stats[3]._sum.total || 0,
      allOrders: recentOrders,
      isAdmin: true,
    });
  } catch (error) {
    console.error("Admin dashboard error:", error);
    return NextResponse.json(
      { error: "Internal Server Error", isAdmin: false },
      { status: 500 }
    );
  }
}