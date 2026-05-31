import prisma from "@/lib/prisma";
import { getAuth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { orderDummyData } from "@/assets/assets";

export async function GET(request) {
    try {
        const { userId } = getAuth(request);
        
        if (!userId) {
            return NextResponse.json({ orders: orderDummyData || [] }, { status: 200 });
        }

        const store = await prisma.store.findFirst({
            where: { userId: userId, status: "approved" }
        });

        if (!store) {
            return NextResponse.json({ orders: [] }, { status: 200 });
        }

        const orders = await prisma.order.findMany({
            where: { storeId: store.id },
            include: {
                orderItems: {
                    include: { product: true }
                },
                user: true
            },
            orderBy: { createdAt: "desc" }
        });

        return NextResponse.json({ orders }, { status: 200 });
    } catch (error) {
        console.error("Store orders fetch error:", error);
        return NextResponse.json({ orders: [] }, { status: 200 });
    }
}

export async function PATCH(request) {
    try {
        const { userId } = getAuth(request);
        const { orderId, status } = await request.json();
        
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const store = await prisma.store.findFirst({
            where: { userId: userId, status: "approved" }
        });

        if (!store) {
            return NextResponse.json({ error: "Store not found" }, { status: 404 });
        }

        const validStatuses = ["ORDER_PLACED", "CONFIRMED", "COMPLETED", "CANCELLED"];
        if (!validStatuses.includes(status)) {
            return NextResponse.json({ error: "Invalid status" }, { status: 400 });
        }

        // Get the current order to check its status and items
        const currentOrder = await prisma.order.findFirst({
            where: { id: orderId, storeId: store.id },
            include: {
                orderItems: {
                    include: { product: true }
                }
            }
        });

        if (!currentOrder) {
            return NextResponse.json({ error: "Order not found" }, { status: 404 });
        }

        // Update the order status
        const order = await prisma.order.update({
            where: { id: orderId, storeId: store.id },
            data: { status }
        });

        // Handle ticket inventory adjustments for IN_PERSON_SESSION products
        const isCancelling = status === "CANCELLED" && currentOrder.status !== "CANCELLED";
        const isRestoring = currentOrder.status === "CANCELLED" && status !== "CANCELLED";

        if (isCancelling || isRestoring) {
            for (const item of currentOrder.orderItems) {
                const product = item.product;
                if (product && product.type === "IN_PERSON_SESSION" && product.maxCapacity) {
                    if (isCancelling) {
                        // Return tickets to inventory when cancelling
                        await prisma.product.update({
                            where: { id: product.id },
                            data: {
                                ticketsSold: {
                                    decrement: item.quantity
                                }
                            }
                        });
                    } else if (isRestoring) {
                        // Deduct tickets from inventory when restoring from cancelled
                        await prisma.product.update({
                            where: { id: product.id },
                            data: {
                                ticketsSold: {
                                    increment: item.quantity
                                }
                            }
                        });
                    }
                }
            }
        }

        return NextResponse.json({ message: "Order updated", count: 1 }, { status: 200 });
    } catch (error) {
        console.error("Order update error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}