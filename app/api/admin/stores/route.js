import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { storesDummyData } from "@/assets/assets";

export async function GET() {
    try {
        const pendingStores = await prisma.store.findMany({
            where: { status: "pending" },
            include: { user: true }
        });

        return NextResponse.json({ stores: pendingStores }, { status: 200 });
    } catch (error) {
        console.error("Pending stores fetch error:", error);
        return NextResponse.json({ stores: storesDummyData || [] }, { status: 200 });
    }
}