import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getAuth } from "@clerk/nextjs/server";

export async function POST(request) {
    try {
        const { userId } = await getAuth(request);
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const body = await request.json();
        const { userId: targetUserId } = body;

        if (!targetUserId) {
            return NextResponse.json({ error: "userId required" }, { status: 400 });
        }

        let result;
        try {
            result = await prisma.user.upsert({
                where: { id: targetUserId },
                update: { role: "ADMIN" },
                create: {
                    id: targetUserId,
                    email: "",
                    name: "Admin User",
                    image: "",
                    role: "ADMIN"
                }
            });
        } catch (updateError) {
            console.error("Admin setup error:", updateError);
            return NextResponse.json({ error: "Failed to assign admin role" }, { status: 500 });
        }

        return NextResponse.json({
            message: "Admin role assigned",
            userId: result.id,
            role: result.role
        }, { status: 200 });
    } catch (error) {
        console.error("Setup error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}