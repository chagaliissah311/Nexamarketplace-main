import prisma from "@/lib/prisma";
import { getAuth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export async function GET(request) {
    try {
        // FIX: Added critical 'await' to resolve the asynchronous authentication helper
        const { userId } = await getAuth(request);
        
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const orders = await prisma.order.findMany({
            where: { userId: userId },
            include: {
                orderItems: {
                    include: { product: true }
                },
                store: true
            },
            orderBy: { createdAt: "desc" }
        });

        return NextResponse.json({ orders }, { status: 200 });
    } catch (error) {
        console.error("User orders fetch error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
