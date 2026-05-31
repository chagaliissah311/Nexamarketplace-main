import prisma from "@/lib/prisma";
import { getAuth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { orderDummyData } from "@/assets/assets";

export async function GET(request) {
    try {
        const { userId } = getAuth(request);
        
        if (!userId) {
            // Return dummy data for unauthenticated users
            return NextResponse.json({ orders: orderDummyData || [] }, { status: 200 });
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
        // Return dummy data on database error
        return NextResponse.json({ orders: orderDummyData || [] }, { status: 200 });
    }
}