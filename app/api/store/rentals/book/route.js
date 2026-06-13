import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAuth } from "@clerk/nextjs/server";

export async function POST(request) {
  try {
    const { userId } = await getAuth(request);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { rentalId, phone } = body;

    if (!rentalId || !phone) {
      return NextResponse.json({ error: "rentalId and phone are required" }, { status: 400 });
    }

    const rental = await prisma.product.findUnique({
      where: { id: rentalId },
      select: {
        id: true,
        name: true,
        storeId: true,
        viewingFee: true,
        isAvailable: true,
        category: true,
      },
    });

    if (!rental || rental.category !== "KENYAN_RENTAL_HOUSES") {
      return NextResponse.json({ error: "Rental not found" }, { status: 404 });
    }

    if (!rental.isAvailable) {
      return NextResponse.json({ error: "This rental is not available for viewing" }, { status: 400 });
    }

    const store = await prisma.store.findUnique({
      where: { id: rental.storeId },
      select: { id: true, userId: true },
    });

    if (!store || store.userId === userId) {
      return NextResponse.json({ error: "You cannot book your own property" }, { status: 403 });
    }

    const viewingFee = Number(rental.viewingFee || 200);

    const order = await prisma.order.create({
      data: {
        userId,
        storeId: rental.storeId,
        total: viewingFee,
        status: "VIEWING_SCHEDULED",
        paymentMethod: "MPESA",
        orderItems: {
          create: {
            productId: rental.id,
            quantity: 1,
            price: viewingFee,
          },
        },
      },
      include: { orderItems: true },
    });

    const stkRes = await fetch("/api/stkpush", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: viewingFee, phone }),
    });

    const stkData = await stkRes.json();

    if (!stkRes.ok || !stkData.success) {
      await prisma.order.update({
        where: { id: order.id },
        data: { status: "CANCELLED" },
      });
      return NextResponse.json({ error: stkData.error || "Payment initiation failed" }, { status: 400 });
    }

    await prisma.order.update({
      where: { id: order.id },
      data: { checkoutRequestId: stkData.data?.CheckoutRequestID || null },
    });

    return NextResponse.json({
      message: "Viewing booking created",
      order,
      stk: stkData,
    });
  } catch (error) {
    console.error("Rental booking error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
