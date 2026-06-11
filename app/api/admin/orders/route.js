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

    const queryOptions = { 
      orderBy: { createdAt: "desc" }, 
      where: {} 
    };

    if (user.role === "VENDOR") {
      // 1. Get the store record belonging to this vendor user account safely via userId relation
      const vendorStore = await prisma.store.findUnique({
        where: { userId: userId }
      });

      if (!vendorStore) {
        // If they are a VENDOR role but have no store created yet, return empty list safely
        return NextResponse.json({ orders: [] }, { status: 200 });
      }

      // 2. FIX: Locked down orders by filtering through orderItems -> product -> storeId
      // Verified: Your Order model also has a direct storeId relation field linked to Store
      queryOptions.where = {
        storeId: vendorStore.id
      };
      
      /* 
         NOTE: If you ever need to find orders based on single item origins instead of 
         the top-level Order.storeId column, the alternate relation path is:
         where: {
           orderItems: {
             some: {
               product: {
                 storeId: vendorStore.id
               }
             }
           }
         }
      */
    }

    // Execute the single, reliable, well-typed database query
    const orders = await prisma.order.findMany(queryOptions);
    console.log(`✅ Orders API: Loaded ${orders.length} filtered orders for role ${user.role}.`);

    return NextResponse.json({ orders }, { status: 200 });

  } catch (error) {
    console.error("🚨 Orders API System Error Collapse:", error);
    // FIX: Changed return status code from 200 to 500 to accurately signal server failure states
    return NextResponse.json({ error: "Internal Server Error", orders: [] }, { status: 500 });
  }
}



