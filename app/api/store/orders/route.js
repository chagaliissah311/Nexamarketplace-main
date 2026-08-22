import prisma from "@/lib/prisma";
import { getStoreOrdersForFulfillment } from "@/lib/queries";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import logger from '@/lib/logger'
import { invalidateCacheTag } from '@/lib/cache';
import { notifyRentalBookingDecided } from '@/services/notification.service';
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: '/api/store/orders' })

export const dynamic = 'force-dynamic';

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

        // Get query parameters for pagination and filtering
        const { searchParams } = new URL(request.url);
        const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
        const limit = Math.min(parseInt(searchParams.get('limit') || '20', 10), 100);
        const status = searchParams.get('status');

        // Use optimized query for orders with all related data
        const orders = await getStoreOrdersForFulfillment(store.id, status, page, limit);

        return NextResponse.json({ orders }, { status: 200 });
    } catch (error) {
        log.error({ err: error }, 'Store orders fetch failed');
        return NextResponse.json({ error: sanitizeErrorMessage(error), orders: [] }, { status: 500 });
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
        const validStatuses = ["ORDER_PLACED", "BOOKING_REQUESTED", "CONFIRMED", "COMPLETED", "CANCELLED", "VIEWING_SCHEDULED", "VIEWING_COMPLETED"];
        if (!validStatuses.includes(status)) {
            return NextResponse.json({ error: "Invalid status parameter" }, { status: 400 });
        }

        let priorStatus = null;
        const result = await prisma.$transaction(async (tx) => {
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

            priorStatus = currentOrder.status;
            const isApprovalRequest = status === "VIEWING_SCHEDULED" && currentOrder.status === "BOOKING_REQUESTED";
            const isRejectionRequest = status === "CANCELLED" && currentOrder.status === "BOOKING_REQUESTED";
            const isCancelling = status === "CANCELLED" && currentOrder.status !== "CANCELLED" && !isRejectionRequest;
            const isRestoring = currentOrder.status === "CANCELLED" && status !== "CANCELLED";

            if (isApprovalRequest) {
                if (!currentOrder.mpesaPhone) {
                    throw new Error("MISSING_PHONE_FOR_STK");
                }
            }

            if (isCancelling || isRestoring) {
                for (const item of currentOrder.orderItems) {
                    const product = item.product;
                    if (product && product.type === "IN_PERSON_SESSION") {
                        if (isCancelling) {
                            await tx.product.update({
                                where: { id: product.id },
                                data: { ticketsSold: { decrement: item.quantity } }
                            });
                        } else if (isRestoring) {
                            const updatedProductState = await tx.product.findUnique({
                                where: { id: product.id },
                                select: { ticketsSold: true, maxCapacity: true }
                            });

                            const maxCap = updatedProductState?.maxCapacity || 0;
                            const currentSold = updatedProductState?.ticketsSold || 0;

                            if (maxCap > 0 && currentSold + item.quantity > maxCap) {
                                throw new Error("CAPACITY_EXCEEDED");
                            }

                            await tx.product.update({
                                where: { id: product.id },
                                data: { ticketsSold: { increment: item.quantity } }
                            });
                        }
                    }
                }
            }

            let updatedOrder;

            if (isApprovalRequest) {
                updatedOrder = await tx.order.update({
                    where: { id: orderId },
                    data: { status: "VIEWING_SCHEDULED" }
                });
                await tx.bookingSlot.updateMany({
                    where: { orderId: orderId, status: "PENDING" },
                    data: { status: "CONFIRMED" }
                });
            } else if (isRejectionRequest) {
                updatedOrder = await tx.order.update({
                    where: { id: orderId },
                    data: { status: "CANCELLED" }
                });
                await tx.bookingSlot.updateMany({
                    where: { orderId: orderId, status: "PENDING" },
                    data: { status: "CANCELLED" }
                });
            } else {
                updatedOrder = await tx.order.update({
                    where: { id: orderId },
                    data: { status }
                });
            }

            return updatedOrder;
        });

                // Trigger payment prompt only after the vendor marks the viewing complete
                // (move MPESA STK initiation from approval -> completion)
                if (status === "VIEWING_COMPLETED" && priorStatus === "VIEWING_SCHEDULED") {
                        try {
                            const orderRecord = await prisma.order.findUnique({ where: { id: orderId } });
                            if (orderRecord && !orderRecord.isPaid) {
                                const now = new Date();
                                const paymentTTL = 15 * 60 * 1000;
                                await prisma.order.update({
                                    where: { id: orderRecord.id },
                                    data: { paymentInitiatedAt: now, paymentExpiresAt: new Date(now.getTime() + paymentTTL) },
                                });
                            }
                            if (orderRecord && orderRecord.paymentMethod === 'MPESA' && !orderRecord.isPaid && orderRecord.mpesaPhone) {
                                const stkUrl = new URL("/api/stkpush", request.url);
                                const stkRes = await fetch(stkUrl.toString(), {
                                    method: "POST",
                                    headers: {
                                        "Content-Type": "application/json",
                                        "x-service-secret": process.env.INTERNAL_SERVICE_SECRET || "",
                                        "x-user-id": orderRecord.userId,
                                    },
                                    body: JSON.stringify({ amount: Number(orderRecord.total), phone: orderRecord.mpesaPhone, orderId: orderRecord.id }),
                                });

                                let stkJson = null;
                                if (stkRes.ok) {
                                    try { stkJson = await stkRes.json(); } catch (e) { stkJson = null; }
                                }

                                if (stkRes.ok && stkJson?.success) {
                                    // persist payment initiation timestamps and checkout id
                                    const now = new Date();
                                    const paymentTTL = 15 * 60 * 1000; // 15 minutes
                                    const expiresAt = new Date(now.getTime() + paymentTTL);
                                    await prisma.order.update({
                                        where: { id: orderRecord.id },
                                        data: {
                                            paymentInitiatedAt: now,
                                            paymentExpiresAt: expiresAt,
                                            checkoutRequestId: stkJson.data?.CheckoutRequestID || stkJson?.CheckoutRequestID || null,
                                            mpesaPhone: String(orderRecord.mpesaPhone),
                                        }
                                    });
                                } else {
                                    log.warn({ orderId, status, stkStatus: stkRes.status, body: stkJson }, "STK push after viewing completed failed");
                                }
                            }
                        } catch (pushError) {
                            log.error({ orderId, err: pushError }, 'Failed to initiate STK push after viewing completed');
                        }
                        const orderRecordPost = await prisma.order.findUnique({ where: { id: orderId } });
                        await notifyRentalBookingDecided(orderId, orderRecordPost?.userId || userId, store.id, userId, true);
                }
        if (status === "CANCELLED" && priorStatus === "BOOKING_REQUESTED") {
            const orderRecord = await prisma.order.findUnique({ where: { id: orderId } });
            await notifyRentalBookingDecided(orderId, orderRecord?.userId || userId, store.id, userId, false);
        }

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

        return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
    }
}
