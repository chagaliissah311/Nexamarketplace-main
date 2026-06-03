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
                rating: { select: { id: true, rating: true, review: true, user: { select: { name: true, image: true } }, createdAt: true } }
            }
        });

        if (product) {
            if (product.store) {
                product.store.userId = undefined;
                product.store.user = undefined;
            }
            return NextResponse.json({ product }, { status: 200 });
        }

        const dummyProduct = productDummyData?.find(p => p.id === productId) || null;
        return NextResponse.json({ product: dummyProduct }, { status: 200 });
    } catch (error) {
        console.error("Product fetch error:", error);
        const { searchParams } = new URL(request.url);
        const productId = searchParams.get("id");
        const dummyProduct = productDummyData?.find(p => p.id === productId) || null;
        return NextResponse.json({ product: dummyProduct }, { status: 200 });
    }
}
