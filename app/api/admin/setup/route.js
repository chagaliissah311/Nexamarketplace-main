import prisma from "@/lib/prisma";
import { getAuth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export async function POST(request) {
    const { userId } = getAuth(request);
    
    // Only allow in development or with secret key
    if (process.env.NODE_ENV === "production") {
        const authHeader = request.headers.get("authorization");
        if (authHeader !== `Bearer ${process.env.ADMIN_SETUP_SECRET}`) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }
    }

    try {
        const { email, targetUserId } = await request.json();
        
        let user;
        if (targetUserId) {
            user = await prisma.user.findUnique({
                where: { id: targetUserId }
            });
        } else if (email) {
            user = await prisma.user.findUnique({
                where: { email }
            });
        } else {
            return NextResponse.json({ error: "Email or userId required" }, { status: 400 });
        }

        if (!user) {
            return NextResponse.json({ error: "User not found" }, { status: 404 });
        }

        const updatedUser = await prisma.user.update({
            where: { id: user.id },
            data: { role: "ADMIN" }
        });

        return NextResponse.json({ 
            message: "Admin role assigned successfully",
            userId: updatedUser.id,
            email: updatedUser.email
        }, { status: 200 });
    } catch (error) {
        console.error("Error setting admin role:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}