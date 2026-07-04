import prisma from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import logger from '@/lib/logger'

const log = logger.child({ route: '/api/store' })

// ⚡ FIX: Force dynamic to prevent caching issues on Vercel
export const dynamic = 'force-dynamic';
export const maxDuration = 30; // Optional: extend if needed (Pro plan)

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

// ⚡ FIX: Added missing POST handler for store creation
export async function POST(request) {
    try {
        const { userId } = await auth();
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const body = await request.json();
        
        // Validate required fields
        if (!body.name || !body.slug) {
            return NextResponse.json(
                { error: "Name and slug are required" }, 
                { status: 400 }
            );
        }

        // Check if store already exists for this user
        const existing = await prisma.store.findFirst({
            where: { userId: userId }
        });

        if (existing) {
            return NextResponse.json(
                { error: "Store already exists for this user" }, 
                { status: 409 }
            );
        }

        const store = await prisma.store.create({
            data: {
                userId: userId,
                name: body.name,
                slug: body.slug,
                status: "pending", // or "approved" depending on your flow
                isActive: true,
                // add other fields as needed
            }
        });

        return NextResponse.json({ store }, { status: 201 });
    } catch (error) {
        log.error({ err: error }, 'Store creation failed');
        
        // Handle specific Prisma errors
        if (error.code === 'P2002') {
            return NextResponse.json(
                { error: "Store with this slug already exists" }, 
                { status: 409 }
            );
        }
        
        return NextResponse.json(
            { error: "Internal Server Error" }, 
            { status: 500 }
        );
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