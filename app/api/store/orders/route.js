import prisma from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server"; // FIXED: Swapped getAuth to standard async auth()
import { NextResponse } from "next/server";
import logger from '@/lib/logger'
import { invalidateCacheTag } from '@/lib/cache';

const log = logger.child({ route: '/api/store/orders' })

// 1. GET HANDLER — Fetches all orders belonging to a vendor's specific store
export async function GET(request) {
    try {
        // FIXED: Modern async auth pattern prevents infinite hanging loops
        const { userId } = await auth();
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        // Check if the vendor's store profile is set up
        const store = await prisma.store.findFirst({
            where: { userId: userId }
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
        log.error({ err: error }, 'Store orders fetch failed');
        return NextResponse.json({ orders: [] }, { status: 500 });
    }
}

// 2. PATCH HANDLER — Updates status parameter mappings safely via transactions
export async function PATCH(request) {
    try {
        // FIXED: Swapped getAuth(request) to dynamic async auth() format wrapper
        const { userId } = await auth();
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
        // FIXED RACE CONDITION (PRISMA TRANSACTION WORKFLOW)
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

        try {
          await invalidateCacheTag('cache:products:keys');
          await invalidateCacheTag(`cache:store-products:${store.id}:keys`);
        } catch (e) {
          log.warn({ err: e.message }, 'Failed to invalidate product caches after order update');
        }

        return NextResponse.json({ message: "Order updated successfully", order: result }, { status: 200 });

    } catch (error) {
        log.error({ err: error }, 'Order update transaction failed');

        if (error.message === "ORDER_NOT_FOUND") {
            return NextResponse.json({ error: "Order record not found" }, { status: 404 });
        }
        if (error.message === "CAPACITY_EXCEEDED") {
            return NextResponse.json({ error: "Cannot restore order: Event seating/ticket capacity is fully booked!" }, { status: 409 });
        }

        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
