import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function POST(request) {
    try {
        const body = await request.json();
        const { userId } = body;

        if (!userId) {
            return NextResponse.json({ error: "userId required" }, { status: 400 });
        }

        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: { role: "ADMIN" }
        }).catch(async () => {
            return await prisma.user.create({
                data: {
                    id: userId,
                    email: "admin@nexa.co.ke",
                    name: "Admin User",
                    image: "",
                    role: "ADMIN"
                }
            });
        });

        return NextResponse.json({
            message: "Admin role assigned",
            userId: updatedUser.id
        }, { status: 200 });
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}