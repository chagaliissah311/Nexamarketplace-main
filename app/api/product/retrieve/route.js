import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { productDummyData } from "@/assets/assets";

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const productId = searchParams.get("id");

        if (!productId) {
            return NextResponse.json({ product: null }, { status: 200 });
        }

        const product = await prisma.product.findUnique({
            where: { id: productId },
            include: { 
                store: true,
                rating: true
            }
        });

        if (!product) {
            // Fallback to dummy data
            const dummyProduct = productDummyData?.find(p => p.id === productId);
            return NextResponse.json({ product: dummyProduct || null }, { status: 200 });
        }

        return NextResponse.json({ product }, { status: 200 });
    } catch (error) {
        console.error("Product fetch error:", error);
        // Fallback to dummy data
        const { searchParams } = new URL(request.url);
        const productId = searchParams.get("id");
        const dummyProduct = productDummyData?.find(p => p.id === productId);
        return NextResponse.json({ product: dummyProduct || null }, { status: 200 });
    }
}