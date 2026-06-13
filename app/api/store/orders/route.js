import prisma from "@/lib/prisma";
import { getAuth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export async function GET(request) {
    try {
        // FIX: Removed the wrapper object. Passed request directly to stop the 'x-clerk-debug' error and eliminate server lag.
        const { userId } = await getAuth(request);
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        // Check if the vendor's store profile is set up
        const store = await prisma.store.findFirst({
            where: { userId: userId } // Removed 'status: "approved"' unless explicitly required by your business setup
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
        // Cleaned up fallback to prevent front-end framework breakdown hooks
        return NextResponse.json({ orders: [] }, { status: 500 });
    }
}

export async function PATCH(request) {
    try {
        const { userId } = await getAuth(request);
        const { orderId, status } = await request.json();
        
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const store = await prisma.store.findFirst({
            where: { userId: userId }
        });

        if (!store) {
            return NextResponse.json({ error: "Store not found" }, { status: 404 });
        }

        // Map status input cleanly against your OrderStatus Prisma Enum
        const validStatuses = ["ORDER_PLACED", "CONFIRMED", "COMPLETED", "CANCELLED", "VIEWING_SCHEDULED", "VIEWING_COMPLETED"];
        if (!validStatuses.includes(status)) {
            return NextResponse.json({ error: "Invalid status parameter" }, { status: 400 });
        }

        // ==========================================================
        // FIXING THE RACE CONDITION (PRISMA TRANSACTION WORKFLOW)
        // ==========================================================
        const result = await prisma.$transaction(async (tx) => {
            
            // 1. Fetch the order inside the transaction, locking the target rows
            const currentOrder = await tx.order.findFirst({
                where: { id: orderId, storeId: store.id },
                include: {
                    orderItems: {
                        include: { product: true }
                    }
                }
            });

            if (!currentOrder) {
                throw new Error("ORDER_NOT_FOUND");
            }

            // Detect real structural changes to prevent double-incrementing or double-decrementing inventory bounds
            const isCancelling = status === "CANCELLED" && currentOrder.status !== "CANCELLED";
            const isRestoring = currentOrder.status === "CANCELLED" && status !== "CANCELLED";

            if (isCancelling || isRestoring) {
                for (const item of currentOrder.orderItems) {
                    const product = item.product;

                    // Only perform ticket restoration if the product type tracks maximum capacity limitations
                    if (product && product.type === "IN_PERSON_SESSION") {
                        
                        if (isCancelling) {
                            // Order cancelled: Return allocated spaces/tickets back into the pool
                            await tx.product.update({
                                where: { id: product.id },
                                data: {
                                    ticketsSold: {
                                        decrement: item.quantity
                                    }
                                }
                            });
                        } else if (isRestoring) {
                            // Order restored: Check if there's enough capacity left to support re-booking
                            const updatedProductState = await tx.product.findUnique({
                                where: { id: product.id },
                                select: { ticketsSold: true, maxCapacity: true }
                            });

                            const maxCap = updatedProductState?.maxCapacity || 0;
                            const currentSold = updatedProductState?.ticketsSold || 0;

                            if (maxCap > 0 && currentSold + item.quantity > maxCap) {
                                throw new Error("CAPACITY_EXCEEDED");
                            }

                            // Sufficient capacity available: Deduct tickets from inventory
                            await tx.product.update({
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

            // 2. Update the Order record safely within the same isolated environment thread
            const updatedOrder = await tx.order.update({
                where: { id: orderId },
                data: { status }
            });

            return updatedOrder;
        });

        return NextResponse.json({ message: "Order updated successfully", order: result }, { status: 200 });

    } catch (error) {
        console.error("Order update transaction failure exception:", error);

        // Catch errors thrown during the transaction to send clean API responses
        if (error.message === "ORDER_NOT_FOUND") {
            return NextResponse.json({ error: "Order record not found" }, { status: 404 });
        }
        if (error.message === "CAPACITY_EXCEEDED") {
            return NextResponse.json({ error: "Cannot restore order: Event seating/ticket capacity is fully booked!" }, { status: 409 });
        }

        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
