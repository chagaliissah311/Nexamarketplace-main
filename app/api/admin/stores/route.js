import prisma from "@/lib/prisma";
import { getAuth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { storesDummyData } from "@/assets/assets";

export async function GET(request) {
    const { userId } = getAuth(request)

    if (!userId) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { role: true }
    });

    if (user?.role !== "ADMIN") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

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