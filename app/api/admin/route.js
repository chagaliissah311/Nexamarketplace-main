// app/api/admin/route.js
import prisma from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export async function GET(request) {
  try {
    // 1. Get auth details securely from Clerk
    const { userId, sessionClaims } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized", isAdmin: false }, { status: 401 });
    }

    // 2. Extrapolate email instantly from JWT claims (No outbound fetch call!)
    // Default fallback tries standard Clerk claims formats
    const clerkEmail = (
      sessionClaims?.email || 
      sessionClaims?.email_address || 
      sessionClaims?.primary_email || 
      ""
    ).toLowerCase();

    const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase();
    if (!adminEmail) {
      throw new Error("ADMIN_EMAIL environment variable is not configured");
    }
    
    const isAdminByEmail = clerkEmail && clerkEmail === adminEmail;

    // 3. Look up user role by Clerk ID in your DB
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    const isAdminByDb = user?.role === "ADMIN";

    // 4. Block access if neither verification layers match
    if (!isAdminByEmail && !isAdminByDb) {
      return NextResponse.json({ error: "Forbidden", isAdmin: false }, { status: 403 });
    }

    // 5. Fetch dashboard stats inside a safe try/catch block
    let stats = [0, 0, 0, { _sum: { total: 0 } }];
    let recentOrders = [];

    try {
      stats = await prisma.$transaction([
        prisma.product.count(),
        prisma.order.count(),
        prisma.store.count(),
        prisma.order.aggregate({
          where: { isPaid: true },
          _sum: { total: true }
        }),
      ]);

      recentOrders = await prisma.order.findMany({
        take: 20,
        orderBy: { createdAt: "desc" },
        select: { createdAt: true, total: true, id: true },
      });
    } catch (dbError) {
      console.error("Prisma stats fetching failed:", dbError);
    }

    // 6. Calculate platform cut split parameters
    const grossRevenue = stats[3]?._sum?.total || 0;
    const platformCommissionRate = 0.10; 
    const platformRevenue = grossRevenue * platformCommissionRate;

    // 7. Return matching frontend state structure
    return NextResponse.json({
      products: stats[0] || 0,
      orders: stats[1] || 0,
      stores: stats[2] || 0,
      revenue: grossRevenue,
      platformRevenue: platformRevenue, 
      allOrders: recentOrders,
      isAdmin: true,
    }, { status: 200 });

  } catch (error) {
    console.error("Admin dashboard catastrophic error:", error);
    return NextResponse.json(
      { error: "Internal Server Error", isAdmin: false },
      { status: 500 }
    );
  }
}