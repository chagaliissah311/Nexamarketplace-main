import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function POST(request) {
    try {
        const body = await request.json().catch(() => ({}));
        const { email, targetUserId } = body;

        if (!email && !targetUserId) {
            return NextResponse.json({ error: "Email or userId required" }, { status: 400 });
        }

        // Allow in development without auth, or with secret key in production
        const isProduction = process.env.NODE_ENV === "production";
        if (isProduction) {
            const authHeader = request.headers.get("authorization");
            if (authHeader !== `Bearer ${process.env.ADMIN_SETUP_SECRET}`) {
                return NextResponse.json({ error: "Unauthorized - add secret header in production" }, { status: 401 });
            }
        }

        let user;
        try {
            if (targetUserId) {
                user = await prisma.user.findUnique({
                    where: { id: targetUserId }
                });
            } else if (email) {
                user = await prisma.user.findUnique({
                    where: { email }
                });
            }
        } catch (prismaError) {
            console.error("Prisma query error:", prismaError);
            return NextResponse.json({
                error: "Database connection failed",
                details: prismaError.message
            }, { status: 500 });
        }

        if (!user) {
            // Try to find by partial email match
            try {
                const potentialUsers = await prisma.user.findMany({
                    where: { email: { contains: email || "" } },
                    select: { id: true, email: true }
                });
                return NextResponse.json({
                    error: "User not found with exact email. Potential matches:",
                    users: potentialUsers
                }, { status: 404 });
            } catch (e) {
                return NextResponse.json({
                    error: "User not found. Please sign in first to create your user record.",
                    hint: "Sign in at the homepage, then try again."
                }, { status: 404 });
            }
        }

        const updatedUser = await prisma.user.update({
            where: { id: user.id },
            data: { role: "ADMIN" }
        });

        return NextResponse.json({
            message: "Admin role assigned successfully in database",
            userId: updatedUser.id,
            email: updatedUser.email,
            role: updatedUser.role
        }, { status: 200 });
    } catch (error) {
        console.error("Error setting admin role:", error);
        return NextResponse.json({ error: "Internal Server Error", details: error.message }, { status: 500 });
    }
}