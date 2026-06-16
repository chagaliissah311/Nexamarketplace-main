import prisma from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/ratelimit";

// --- GET METHOD: FETCH ALL FILTERED ORDERS WITH DEEP RELATIONS ---
export async function GET(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized", orders: [] }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });

    if (user?.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden", orders: [] }, { status: 403 });
    }

    const queryOptions = {
      orderBy: { createdAt: "desc" },
      where: {},
      include: {
        user: {
          select: { name: true, email: true },
        },
        orderItems: {
          include: {
            product: {
              select: { name: true, images: true, category: true, type: true, storeId: true },
            },
          },
        },
      },
    };

    const orders = await prisma.order.findMany(queryOptions);
    return NextResponse.json({ orders }, { status: 200 });
  } catch (error) {
    console.error("🚨 Orders API System Error Collapse:", error);
    return NextResponse.json({ error: "Internal Server Error", orders: [] }, { status: 500 });
  }
}

// --- PATCH METHOD: LIVE STATUS TRACKING ---
export async function PATCH(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = checkRateLimit(`admin-orders:${ip}`, 30, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });

    if (user?.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const { orderId, status } = body;

    if (!orderId || !status) {
      return NextResponse.json({ error: "Missing required fields: orderId, status" }, { status: 400 });
    }

    let targetStatus = status.toUpperCase();
    const statusAliases = {
      PENDING: "ORDER_PLACED",
      PROCESSING: "CONFIRMED",
      SHIPPED: "VIEWING_SCHEDULED",
      DELIVERED: "COMPLETED",
      FAILED: "CANCELLED",
    };
    targetStatus = statusAliases[targetStatus] || targetStatus;

    const validStatuses = ["ORDER_PLACED", "CONFIRMED", "COMPLETED", "CANCELLED", "VIEWING_SCHEDULED", "VIEWING_COMPLETED", "DISPUTED", "REFUNDED"];
    if (!validStatuses.includes(targetStatus)) {
      return NextResponse.json({ error: `Invalid status: ${status}` }, { status: 400 });
    }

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
