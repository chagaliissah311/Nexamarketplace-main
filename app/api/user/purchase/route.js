import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getAuth } from "@clerk/nextjs/server";

export async function GET(request) {
  try {
    const { userId } = await getAuth(request);
    if (!userId) {
      return NextResponse.json({ hasPurchased: false }, { status: 200 });
    }

    const { searchParams } = new URL(request.url);
    const productId = searchParams.get("productId");

    if (!productId) {
      return NextResponse.json({ error: "Missing productId" }, { status: 400 });
    }

    const purchasedItem = await prisma.orderItem.findFirst({
      where: {
        productId,
        order: { userId },
      },
      include: {
        order: { select: { userId: true } },
      },
    });

    return NextResponse.json({ hasPurchased: Boolean(purchasedItem) }, { status: 200 });
  } catch (error) {
    console.error("Purchase verify error:", error);
    return NextResponse.json({ hasPurchased: false }, { status: 200 });
  }
}