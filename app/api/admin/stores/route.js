import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/admin/stores" });

export const dynamic = "force-dynamic";

export async function GET(request) {
    const authResult = await requireAdmin(request);
    if (!authResult.authorized) {
        return NextResponse.json({ error: authResult.reason }, { status: 401 });
    }

    try {
        const stores = await prisma.store.findMany({
            include: {
                user: { select: { id: true, name: true, email: true } },
                landlordVerification: true,
            }
        });

        return NextResponse.json({ stores: stores || [] }, { status: 200 });
    } catch (error) {
        log.error({ err: error }, 'Stores fetch failed');
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}