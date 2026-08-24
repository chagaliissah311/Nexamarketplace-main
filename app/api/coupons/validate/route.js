import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { code } = await request.json().catch(() => ({}));
    const normalizedCode = String(code || "").trim().toUpperCase();
    if (!normalizedCode) return NextResponse.json({ error: "Coupon code is required" }, { status: 400 });

    const coupon = await prisma.coupon.findUnique({ where: { code: normalizedCode } });
    if (!coupon || !coupon.isPublic || new Date(coupon.expiresAt) <= new Date()) {
      return NextResponse.json({ error: "Coupon is invalid or expired" }, { status: 400 });
    }

    if (coupon.forNewUser) {
      const previousOrder = await prisma.order.findFirst({ where: { userId }, select: { id: true } });
      if (previousOrder) return NextResponse.json({ error: "This coupon is for new users only" }, { status: 400 });
    }

    const discount = Number(coupon.discount);
    if (!Number.isFinite(discount) || discount <= 0 || discount > 100) {
      return NextResponse.json({ error: "Coupon discount is invalid" }, { status: 400 });
    }

    return NextResponse.json({
      coupon: {
        code: coupon.code,
        description: coupon.description,
        discount,
        expiresAt: coupon.expiresAt,
      },
    });
  } catch {
    return NextResponse.json({ error: "Unable to validate coupon" }, { status: 500 });
  }
}
