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
    const { productId, rating, review, orderId } = body;

    if (!productId || !rating) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const finalOrderId = orderId || `review-${userId}-${productId}`;

    const existing = await prisma.rating.findUnique({
      where: {
        userId_productId_orderId: { userId, productId, orderId: finalOrderId },
      },
    });

    if (existing) {
      return NextResponse.json({ error: "You already reviewed this product" }, { status: 409 });
    }

    const newRating = await prisma.rating.create({
      data: {
        rating,
        review: review || "",
        userId,
        productId,
        orderId: finalOrderId,
      },
      include: {
        user: { select: { id: true, name: true, image: true } },
        product: { select: { id: true, name: true, category: true } },
      },
    });

    return NextResponse.json({ rating: newRating }, { status: 201 });
  } catch (error) {
    console.error("Rating error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}