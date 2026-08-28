import { getOwnerDashboardSummary, setApprovedStoreActivity } from "@/modules/stores";
import cache from "@/lib/cache";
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

        // Use cache for store dashboard (will be invalidated on updates)
        const store = await cache.getCachedStoreDashboard(userId, async () => {
            return getOwnerDashboardSummary(userId);
        });

        return NextResponse.json({ 
            store: store ?? null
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
        const { isActive } = await request.json();
        
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        if (typeof isActive !== 'boolean') {
            return NextResponse.json(
                { error: "isActive must be a boolean" }, 
                { status: 400 }
            );
        }

        const result = await setApprovedStoreActivity(userId, isActive);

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
