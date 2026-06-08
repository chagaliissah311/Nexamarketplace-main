import prisma from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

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

    let orders = [];
    const queryOptions = { orderBy: { createdAt: "desc" }, where: {} };

    try {
      if (user.role === "VENDOR") {
        // 1. Get the store record belonging to this vendor user account first
        const vendorStore = await prisma.store.findFirst({
          where: {
            OR: [
              { userId: userId },
              { id: userId }
            ]
          }
        });

        if (vendorStore) {
          // 2. HARD LOCK DOWN: Filter orders where the product purchased belongs to this store ID string
          queryOptions.where = {
            products: {
              some: {
                storeId: vendorStore.id
              }
            }
          };
        } else {
          // Fallback if no store doc is discovered
          queryOptions.where = { storeId: userId };
        }
      }

      orders = await prisma.order.findMany(queryOptions);
      console.log(`✅ Orders API: Loaded ${orders.length} filtered orders for role ${user.role}.`);

    } catch (dbOrdersError) {
      console.warn("⚠️ Deep relation order filter failed. Trying safe fallback column filters:", dbOrdersError.message);
      
      try {
        // Fallback column checks commonly deployed if orders possess a direct structural store tracking field
        const fallbackOptions = { orderBy: { createdAt: "desc" }, where: {} };
        if (user.role === "VENDOR") {
          fallbackOptions.where.storeId = userId; 
        }
        orders = await prisma.order.findMany(fallbackOptions);
      } catch (nestedError) {
        console.error("❌ Orders API Query totally collapsed:", nestedError.message);
        orders = []; // Empty array ensures front-end SWR checking handles response smoothly
      }
    }

    return NextResponse.json({ orders }, { status: 200 });

  } catch (error) {
    console.error("🚨 Orders API System Error Collapse:", error);
    return NextResponse.json({ error: "Internal Server Error", orders: [] }, { status: 200 });
  }
}


