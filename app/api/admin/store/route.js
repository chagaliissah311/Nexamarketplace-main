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

        const adminUser = await prisma.user.findUnique({
            where: { id: userId },
            select: { role: true }
        });

        if (adminUser?.role !== "ADMIN") {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        if (!["approved", "rejected", "pending"].includes(status)) {
            return NextResponse.json({ error: "Invalid status" }, { status: 400 });
        }

        const updatedStore = await prisma.store.update({
            where: { id: storeId },
            data: { status }
        });

        if (status === "approved") {
            await prisma.user.update({
                where: { id: updatedStore.userId },
                data: { role: "VENDOR" }
            });
        }

        return NextResponse.json({ message: "Store updated", store: updatedStore }, { status: 200 });
    } catch (error) {
        console.error("Admin store approval error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

        // Check if user exists in our database, if not create them (similar to webhook)
        let adminUser = await prisma.user.findUnique({
            where: { id: userId }
        });

        if (!adminUser) {
            // User doesn't exist in our database, we need to get their info from Clerk
            // For now, we'll create a basic user record - in a real app, you might want to fetch from Clerk API
            // or rely on the webhook to have created it already
            // But to prevent the error, we'll create a minimal user record
            adminUser = await prisma.user.create({
                data: {
                    id: userId,
                    email: "", // Will be updated when webhook fires or user updates profile
                    name: "Clerk User", // Placeholder
                    image: null // Set to null instead of empty string to prevent Next.js Image error
                }
            });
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