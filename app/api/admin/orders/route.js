import prisma from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

// --- GET METHOD: FETCH ALL FILTERED ORDERS WITH DEEP RELATIONS ---
export async function GET(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized", orders: [] }, { status: 401 });
    }

    // Lookup user role permissions safely
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });

    if (user?.role !== "ADMIN" && user?.role !== "VENDOR") {
      return NextResponse.json({ error: "Forbidden", orders: [] }, { status: 403 });
    }

    // FIXED: Removed the invalid coupon include statement
    const queryOptions = { 
      orderBy: { createdAt: "desc" }, 
      where: {},
      include: {
        user: {
          select: { name: true, email: true }
        },
        orderItems: {
          include: {
            product: {
              select: { name: true, images: true, category: true, type: true, storeId: true }
            }
          }
        }
      }
    };

    if (user.role === "VENDOR") {
      const vendorStore = await prisma.store.findUnique({
        where: { userId: userId }
      });

      if (!vendorStore) {
        return NextResponse.json({ orders: [] }, { status: 200 });
      }

      queryOptions.where = {
        storeId: vendorStore.id
      };
    }

    // Execute the database lookup with attached structures
    const orders = await prisma.order.findMany(queryOptions);
    console.log(`✅ Orders API: Loaded ${orders.length} complete orders with relations for role ${user.role}.`);

    return NextResponse.json({ orders }, { status: 200 });

  } catch (error) {
    console.error("🚨 Orders API System Error Collapse:", error);
    return NextResponse.json({ error: "Internal Server Error", orders: [] }, { status: 500 });
  }
}

// --- PATCH METHOD: LIVE STATUS TRACKING (WITH ENUM ALIGNMENT GUARD) ---
export async function PATCH(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Verify authorized modification clearance
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });

    if (user?.role !== "ADMIN" && user?.role !== "VENDOR") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // 1. Extract payloads passed from state handler functions
    const body = await request.json();
    const { orderId, status } = body;

    if (!orderId || !status) {
      return NextResponse.json({ error: "Missing required fields: orderId, status" }, { status: 400 });
    }

    // 2. Add Alignment Guard: Intercept 'DELIVERED' or 'delivered' and map it to DB Enum 'COMPLETED'
    let targetStatus = status.toUpperCase();
    if (targetStatus === 'DELIVERED') {
      targetStatus = 'COMPLETED';
    }

    const validStatuses = ["PENDING", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED", "REFUNDED", "FAILED", "VIEWING_SCHEDULED", "VIEWING_COMPLETED", "COMPLETED"];
    if (!validStatuses.includes(targetStatus)) {
      return NextResponse.json({ error: `Invalid status: ${status}` }, { status: 400 });
    }

    // Guard checking: VENDORS must only mutate actions targeting their own workspace
    if (user.role === "VENDOR") {
      const vendorStore = await prisma.store.findUnique({
        where: { userId: userId }
      });

      const orderTarget = await prisma.order.findUnique({
        where: { id: orderId },
        select: { storeId: true }
      });

      if (!vendorStore || orderTarget?.storeId !== vendorStore.id) {
        return NextResponse.json({ error: "Unauthorized access modification boundary." }, { status: 403 });
      }
    }

    // 3. Commit tracking alteration directly using the sanitized status variable
    const updatedOrder = await prisma.order.update({
      where: { id: orderId },
      data: { status: targetStatus }, 
    });

    console.log(`🚀 Order Status Updated: ID ${orderId} changed to ${targetStatus}`);
    return NextResponse.json({ success: true, order: updatedOrder }, { status: 200 });

  } catch (error) {
    console.error("🚨 Orders API PATCH Error Collapse:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}



