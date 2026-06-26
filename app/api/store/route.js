import prisma from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import logger from '@/lib/logger'

const log = logger.child({ route: '/api/store' })

export async function GET(request) {
    try {
        // ⚡ FIX: Pass the raw request object directly to avoid Clerk runtime errors
        const { userId } = await auth();
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const store = await prisma.store.findFirst({
            where: { userId: userId, status: "approved" },
            include: {
                _count: {
                    select: { products: true, orders: true }
                }
            }
        });

        if (!store) {
            return NextResponse.json({ store: null }, { status: 200 });
        }

        return NextResponse.json({ store }, { status: 200 });
    } catch (error) {
        log.error({ err: error }, 'Store fetch failed');
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

export async function PATCH(request) {
    try {
        // ⚡ FIX: Pass the raw request object directly to avoid Clerk runtime errors
        const { userId } = await auth();
        const { isActive } = await request.json();
        
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        await prisma.store.updateMany({
            where: { userId: userId, status: "approved" },
            data: { isActive }
        });

        return NextResponse.json({ message: "Store updated" }, { status: 200 });
    } catch (error) {
        log.error({ err: error }, 'Store update failed');
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}