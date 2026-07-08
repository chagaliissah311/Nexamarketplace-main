import prisma from "@/lib/prisma";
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

        const store = await prisma.store.findFirst({
            where: { userId: userId, status: "approved" },
            include: {
                _count: {
                    select: { products: true, orders: true }
                }
            }
        });

        return NextResponse.json({ store: store ?? null }, { status: 200 });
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

        const result = await prisma.store.updateMany({
            where: { userId: userId, status: "approved" },
            data: { isActive }
        });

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