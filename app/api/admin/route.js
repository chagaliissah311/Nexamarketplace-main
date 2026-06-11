// app/api/admin/route.js
import prisma from "@/lib/prisma";
import { auth, currentUser } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export async function GET(request) {
  try {
    // 1. Get the authenticated userId securely from Clerk
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized", isAdmin: false }, { status: 401 });
    }

    // 2. Verify email directly from Clerk
    let clerkEmail = "";
    try {
      const clerkUser = await currentUser();
      clerkEmail = clerkUser?.emailAddresses?.[0]?.emailAddress?.toLowerCase() || "";
    } catch (clerkError) {
      console.error("Clerk user fetch failed:", clerkError);
    }

    if (!clerkEmail) {
      return NextResponse.json({ error: "User email not found", isAdmin: false }, { status: 403 });
    }

    const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase();
    if (!adminEmail) {
      throw new Error("ADMIN_EMAIL environment variable is not configured");
    }
    const isAdminByEmail = clerkEmail === adminEmail;

    // 3. Look up user role by Clerk ID in your DB
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    const isAdminByDb = user?.role === "ADMIN";

    // 4. Block access if neither match
    if (!isAdminByEmail && !isAdminByDb) {
      return NextResponse.json({ error: "Forbidden", isAdmin: false }, { status: 403 });
    }

    // 5. Fetch dashboard stats cleanly inside a safe try/catch block
    let stats = [0, 0, 0, { _sum: { total: 0 } }];
    let recentOrders = [];

    try {
      stats = await prisma.$transaction([
        prisma.product.count(),
        prisma.order.count(),
        prisma.store.count(),
        // ✅ FIXED: Filter added to only aggregate revenue from paid orders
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
      console.error("Prisma stats fetching failed. Check if models exist:", dbError);
      // Keeps going so your dashboard frames load instead of crashing hard
    }

    // 6. Return response matching frontend state structure exactly
    return NextResponse.json({
      products: stats[0] || 0,
      orders: stats[1] || 0,
      stores: stats[2] || 0,
      revenue: stats[3]._sum?.total || 0,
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

