import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function POST(request) {
    try {
        const body = await request.json();
        const { userId } = body;

        if (!userId) {
            return NextResponse.json({ error: "userId required" }, { status: 400 });
        }

        let result;
        try {
            result = await prisma.user.update({
                where: { id: userId },
                data: { role: "ADMIN" }
            });
        } catch (updateError) {
            // User might not exist, try to create
            result = await prisma.user.create({
                data: {
                    id: userId,
                    email: "admin@nexa.co.ke",
                    name: "Admin User",
                    image: "",
                    role: "ADMIN"
                }
            });
        }

        return NextResponse.json({
            message: "Admin role assigned",
            userId: result.id,
            role: result.role
        }, { status: 200 });
    } catch (error) {
        console.error("Setup error:", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}