import prisma from "@/lib/prisma";
import { getAuth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export async function PATCH(request) {
    try {
        const { userId } = getAuth(request);
        const { storeId, status } = await request.json();

        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const adminUser = await prisma.user.findFirst({
            where: { id: userId }
        });

        if (!adminUser) {
            return NextResponse.json({ error: "User not found" }, { status: 404 });
        }

        if (!["approved", "rejected", "pending"].includes(status)) {
            return NextResponse.json({ error: "Invalid status" }, { status: 400 });
        }

        const updatedStore = await prisma.store.update({
            where: { id: storeId },
            data: { status }
        });

        return NextResponse.json({ message: "Store updated", store: updatedStore }, { status: 200 });
    } catch (error) {
        console.error("Admin store approval error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}