import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import logger from '@/lib/logger'
import { invalidateCacheTag } from '@/lib/cache';
import { notifyRentalBookingDecided } from '@/modules/notifications';
import { sanitizeErrorMessage } from "@/lib/sanitize";
import { getCurrentAccessibleStore } from "@/modules/stores";
import { listStoreOrders, updateStoreOrder } from "@/modules/orders";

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
        const store = await getCurrentAccessibleStore(userId, request);

        if (!store) {
            return NextResponse.json({ orders: [] }, { status: 200 });
        }

        // Get query parameters for pagination and filtering
        const { searchParams } = new URL(request.url);
        const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
        const limit = Math.min(parseInt(searchParams.get('limit') || '20', 10), 100);
        const status = searchParams.get('status');

        // Use optimized query for orders with all related data
        const orders = await listStoreOrders(store.id, { status, page, limit });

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

        const store = await getCurrentAccessibleStore(userId, request);

        if (!store) {
            return NextResponse.json({ error: "Store not found" }, { status: 404 });
        }

        const transition = await updateStoreOrder(store.id, orderId, status);
        const result = transition.order;
        if (status === "VIEWING_COMPLETED" && transition.priorStatus === "VIEWING_SCHEDULED") {
            await notifyRentalBookingDecided(orderId, transition.buyerId, store.id, userId, true);
        }
        if (status === "CANCELLED" && transition.priorStatus === "BOOKING_REQUESTED") {
            await notifyRentalBookingDecided(orderId, transition.buyerId, store.id, userId, false);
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
        if (error.message === "INVALID_STATUS") return NextResponse.json({ error: "Invalid status parameter" }, { status: 400 });
        if (error.message === "CAPACITY_EXCEEDED") {
            return NextResponse.json({ error: "Cannot restore order: Event seating/ticket capacity is fully booked!" }, { status: 409 });
        }

        return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
    }
}
