import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/ratelimit";

export async function POST(request) {
  try {
    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = checkRateLimit(`withdrawal:${ip}`, 5, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const body = await request.json();
    const { amount, phoneNumber, note } = body;

    if (!amount || amount <= 0) {
      return NextResponse.json({ error: "Valid amount is required" }, { status: 400 });
    }

    if (!phoneNumber || !/^254\d{4,14}$/.test(String(phoneNumber).replace(/[\s-]/g, ''))) {
      return NextResponse.json({ error: "Valid Safaricom phone number is required" }, { status: 400 });
    }

    const auth = (await import("@clerk/nextjs/server")).auth;
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const vendor = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });

    if (!vendor || vendor.role !== "VENDOR") {
      return NextResponse.json({ error: "Vendor account required" }, { status: 403 });
    }

    const balance = await prisma.vendorBalance.findUnique({
      where: { userId },
    });

    if (!balance) {
      return NextResponse.json({ error: "No vendor account found" }, { status: 404 });
    }

    if (amount > balance.balance) {
      return NextResponse.json({ error: "Insufficient balance", available: balance.balance }, { status: 400 });
    }

    const withdrawal = await prisma.withdrawalRequest.create({
      data: {
        userId,
        amount,
        phoneNumber: String(phoneNumber).replace(/[\s-]/g, ''),
        note,
        status: "PENDING",
      },
    });

    await prisma.vendorBalance.update({
      where: { userId },
      data: { balance: { decrement: amount }, heldAmount: { increment: amount } },
    });

    return NextResponse.json({ withdrawal }, { status: 201 });
  } catch (error) {
    console.error("Withdrawal creation error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function GET(request) {
  try {
    const auth = (await import("@clerk/nextjs/server")).auth;
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const withdrawals = await prisma.withdrawalRequest.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    return NextResponse.json({ withdrawals }, { status: 200 });
  } catch (error) {
    console.error("Withdrawal fetch error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
