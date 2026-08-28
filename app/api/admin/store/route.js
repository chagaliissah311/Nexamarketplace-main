import { removeStore, updateStoreModeration } from "@/modules/stores";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import logger from "@/lib/logger";
import { invalidateStoreCache } from "@/lib/cache";

const log = logger.child({ route: "/api/admin/store" });

export const dynamic = "force-dynamic";

export async function PATCH(request) {
    let storeId;
    try {
        const authResult = await requireAdmin(request);
        if (!authResult.authorized) {
            return NextResponse.json({ error: authResult.reason }, { status: 401 });
        }

        const body = await request.json();
        storeId = body.storeId;
        const { status } = body;

        if (!["approved", "rejected", "pending"].includes(status)) {
            return NextResponse.json({ error: "Invalid status" }, { status: 400 });
        }

        let updatedStore;
        try { updatedStore = await updateStoreModeration(storeId, status); }
        catch (error) {
            if (error.message === "LANDLORD_VERIFICATION_REQUIRED") {
                return NextResponse.json({ error: "Approve the landlord verification documents before approving this rental store" }, { status: 400 });
            }
            throw error;
        }
        if (!updatedStore) return NextResponse.json({ error: "Store not found" }, { status: 404 });

        await invalidateStoreCache(updatedStore.userId);

        return NextResponse.json({ message: "Store updated", store: updatedStore }, { status: 200 });
    } catch (error) {
        log.error({ err: error, storeId }, 'Admin store approval failed');
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

export async function DELETE(request) {
    try {
        const authResult = await requireAdmin(request);
        if (!authResult.authorized) {
            return NextResponse.json({ error: authResult.reason }, { status: 401 });
        }

        const { storeId } = await request.json();
        if (!storeId) return NextResponse.json({ error: 'Missing storeId' }, { status: 400 });

        // Soft-delete: mark inactive and set status
        const updated = await removeStore(storeId);
        await invalidateStoreCache(updated.userId);

        return NextResponse.json({ message: 'Store removed', store: updated }, { status: 200 });
    } catch (error) {
        log.error({ err: error }, 'Admin store delete failed');
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
