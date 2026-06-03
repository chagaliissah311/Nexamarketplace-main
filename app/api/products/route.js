import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const search = searchParams.get("search") || "";
        const category = searchParams.get("category") || null;
        const username = searchParams.get("username") || null;

        let where = {};

        if (username) {
            const store = await prisma.store.findFirst({
                where: { username: username.toLowerCase() }
            });
            if (store) {
                where = { storeId: store.id };
            }
        }

        if (search) {
            where = {
                ...where,
                name: { contains: search, mode: "insensitive" }
            };
        }

        if (category && category !== "ALL") {
            where = {
                ...where,
                category: category
            };
        }

        // Only show available products on public explore page
        where = {
            ...where,
            isAvailable: true
        };

        const products = await prisma.product.findMany({
            where,
            include: { 
                store: true,
                rating: true
            }
        });

        return NextResponse.json({ products }, { status: 200 });
    } catch (error) {
        console.error("Products fetch error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}