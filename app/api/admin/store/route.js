import prisma from "@/lib/prisma";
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

        const store = await prisma.store.findUnique({
            where: { id: storeId },
            select: { storeType: true },
        });
        if (!store) return NextResponse.json({ error: "Store not found" }, { status: 404 });
        if (status === "approved" && store.storeType === "RENTALS") {
            const verification = await prisma.landlordVerification.findUnique({ where: { storeId } });
            if (verification?.status !== "approved") {
                return NextResponse.json({ error: "Approve the landlord verification documents before approving this rental store" }, { status: 400 });
            }
        }

        const updatedStore = await prisma.store.update({
            where: { id: storeId },
            data: {
                status,
                isActive: status === 'approved'
            }
        });

        if (status === "approved") {
            const user = await prisma.user.findUnique({
                where: { id: updatedStore.userId },
                select: { role: true },
            });
            if (user?.role === "BUYER") {
                await prisma.user.update({
                    where: { id: updatedStore.userId },
                    data: { role: "VENDOR" },
                });
            }
        }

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
        const updated = await prisma.store.update({ where: { id: storeId }, data: { isActive: false, status: 'deleted' } });
        await invalidateStoreCache(updated.userId);

        return NextResponse.json({ message: 'Store removed', store: updated }, { status: 200 });
    } catch (error) {
        log.error({ err: error }, 'Admin store delete failed');
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
