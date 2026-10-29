import { getCurrentAccessibleStore, getStoreDashboardSummary, setAccessibleStoreActivity } from "@/modules/stores";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import logger from '@/lib/logger'

const log = logger.child({ route: '/api/store' })

export const dynamic = 'force-dynamic';

export async function GET(request) {
    try {
        const { userId } = await auth();
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const selectedStore = await getCurrentAccessibleStore(userId, request);
        if (!selectedStore) {
            if (!new URL(request.url).searchParams.has("storeId")) {
                return NextResponse.json({ store: null }, { status: 200 });
            }
            return NextResponse.json({ error: "Store not found or access denied" }, { status: 403 });
        }
        const store = selectedStore.status === "approved"
            ? await getStoreDashboardSummary(selectedStore.id)
            : null;

        return NextResponse.json({ 
            store: store ? (() => {
                const { userId: storeOwnerId, ...safeStore } = store;
                return { ...safeStore, isOwner: storeOwnerId === userId };
            })() : null,
        }, { 
            status: 200,
            headers: {
                'Cache-Control': 'private, no-store, max-age=0'
            }
        });
    } catch (error) {
        log.error({ err: error }, 'Store fetch failed');
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

export async function PATCH(request) {
    try {
        const { userId } = await auth();
        
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const store = await getCurrentAccessibleStore(userId, request);
        if (!store) return NextResponse.json({ error: "Store not found or access denied" }, { status: 403 });
        const { isActive } = await request.json();
        if (typeof isActive !== 'boolean') {
            return NextResponse.json(
                { error: "isActive must be a boolean" }, 
                { status: 400 }
            );
        }

        const result = await setAccessibleStoreActivity(store.id, isActive);

        if (result.count === 0) {
            return NextResponse.json(
                { error: "No approved store found to update" }, 
                { status: 404 }
            );
        }

        return NextResponse.json(
            { message: "Store updated", count: result.count }, 
            { status: 200 }
        );
    } catch (error) {
        log.error({ err: error }, 'Store update failed');
        return NextResponse.json(
            { error: "Internal Server Error" }, 
            { status: 500 }
        );
    }
}
