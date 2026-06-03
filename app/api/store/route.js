import prisma from "@/lib/prisma";
import { getAuth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { dummyStoreData } from "@/assets/assets";

export async function GET(request) {
    try {
        const { userId } = getAuth(request);
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const store = await prisma.store.findFirst({
            where: { userId: userId, status: "approved" },
            include: {
                _count: {
                    select: { Product: true, Order: true }
                }
            }
        });

        if (!store) {
            return NextResponse.json({ store: null }, { status: 200 });
        }

        return NextResponse.json({ store }, { status: 200 });
    } catch (error) {
        console.error("Store fetch error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

export async function PATCH(request) {
    try {
        const authResult = await requireAdmin(request);
        if (!authResult.authorized) {
            return NextResponse.json({ error: authResult.reason }, { status: 401 });
        }

        const { isActive } = await request.json();

        const store = await prisma.store.updateMany({
            where: { status: "approved" },
            data: { isActive }
        });

        return NextResponse.json({ message: "Store updated" }, { status: 200 });
    } catch (error) {
        console.error("Store update error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

        const store = await prisma.store.findFirst({
            where: { userId: userId, status: "approved" },
            include: {
                _count: {
                    select: { Product: true, Order: true }
                }
            }
        });

        if (!store) {
            return NextResponse.json({ store: null }, { status: 200 });
        }

        return NextResponse.json({ store }, { status: 200 });
    } catch (error) {
        console.error("Store fetch error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

export async function PATCH(request) {
    try {
        const { userId } = getAuth(request);
        const { isActive } = await request.json();
        
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const store = await prisma.store.updateMany({
            where: { userId: userId, status: "approved" },
            data: { isActive }
        });

        return NextResponse.json({ message: "Store updated" }, { status: 200 });
    } catch (error) {
        console.error("Store update error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}