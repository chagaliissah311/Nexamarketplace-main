import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function GET() {
    try {
        await prisma.$queryRaw`SELECT 1`;
        return NextResponse.json({ status: "Database connected successfully" }, { status: 200 });
    } catch (error) {
        console.error("Database connection error:", error);
        return NextResponse.json({ 
            error: "Database connection failed", 
            details: process.env.DATABASE_URL ? "Check credentials" : "DATABASE_URL not set"
        }, { status: 500 });
    }
}