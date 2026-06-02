import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { storesDummyData } from "@/assets/assets";

export async function GET() {
    try {
        const stores = await prisma.store.findMany({
            include: { user: true }
        });

        return NextResponse.json({ stores: stores || [] }, { status: 200 });
    } catch (error) {
        console.error("Pending stores fetch error:", error);
        return NextResponse.json({ stores: storesDummyData || [] }, { status: 200 });
    }
}