import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const payouts = await prisma.withdrawalRequest.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    return NextResponse.json({ payouts });
  } catch (error) {
    console.error("Admin payouts fetch error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const { userId, amount, phoneNumber, note } = body;

    if (!userId || !amount || !phoneNumber) {
      return NextResponse.json({ error: "userId, amount, and phoneNumber are required" }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, name: true, email: true },
    });

    if (!user || user.role !== "VENDOR") {
      return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
    }

    const withdrawal = await prisma.withdrawalRequest.create({
      data: {
        userId,
        amount: Number(amount),
        phoneNumber,
        note: note || null,
        status: "PENDING",
      },
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    return NextResponse.json({ withdrawal }, { status: 201 });
  } catch (error) {
    console.error("Withdrawal creation error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
