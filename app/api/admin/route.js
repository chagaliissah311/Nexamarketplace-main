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

    // 2. Extrapolate email safely from JWT claims
    const clerkEmail = (
      sessionClaims?.email || 
      sessionClaims?.email_address || 
      sessionClaims?.primary_email || 
      ""
    ).toLowerCase();

    // FIXED: Treat missing environment strings gracefully instead of triggering a 500 crash
    const adminEmail = (process.env.ADMIN_EMAIL || "").toLowerCase();
    if (!process.env.ADMIN_EMAIL) {
      console.warn("⚠️ Warning: ADMIN_EMAIL environment variable is not configured.");
    }
    
    const isAdminByEmail = adminEmail !== "" && clerkEmail === adminEmail;

    // 3. Look up user role by Clerk ID in your DB
    let user = null;
    try {
      user = await prisma.user.findUnique({
        where: { id: userId },
        select: { role: true },
      });
    } catch (dbAuthError) {
      console.error("Prisma role verification lookup failed:", dbAuthError);
    }
    const isAdminByDb = user?.role === "ADMIN";

    // 4. Block access if neither verification layers match
    if (!isAdminByEmail && !isAdminByDb) {
      return NextResponse.json({ error: "Forbidden", isAdmin: false }, { status: 403 });
    }

    // 5. Fetch dashboard stats inside a safe try/catch block
    let productsCount = 0;
    let ordersCount = 0;
    let storesCount = 0;
    let grossRevenue = 0;
    let recentOrders = [];

    try {
      const [pCount, oCount, sCount, revenueAgg] = await prisma.$transaction([
        prisma.product.count(),
        prisma.order.count(),
        prisma.store.count(),
        prisma.order.aggregate({
          where: { isPaid: true },
          _sum: { total: true }
        }),
      ]);

      productsCount = pCount;
      ordersCount = oCount;
      storesCount = sCount;
      grossRevenue = revenueAgg?._sum?.total || 0;

      recentOrders = await prisma.order.findMany({
        take: 20,
        orderBy: { createdAt: "desc" },
        select: { createdAt: true, total: true, id: true },
      });
    } catch (dbError) {
      console.error("Prisma stats fetching failed:", dbError);
      // Variables fall back gracefully to safe defaults initialized above
    }

    // 6. Calculate platform cut split parameters safely (Avoid floating point anomalies)
    const platformCommissionRate = 0.10; 
    const platformRevenue = Math.round(grossRevenue * platformCommissionRate * 100) / 100;

    // 7. Return matching frontend state structure
    return NextResponse.json({
      products: productsCount,
      orders: ordersCount,
      stores: storesCount,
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