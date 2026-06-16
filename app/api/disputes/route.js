import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/ratelimit";

const DISPUTE_TRANSITIONS = {
  OPEN: ["VENDOR_RESPONSE", "CANCELLED"],
  VENDOR_RESPONSE: ["ARBITRATION", "RESOLVED_VENDOR", "RESOLVED_BUYER", "CANCELLED"],
  ARBITRATION: ["RESOLVED_BUYER", "RESOLVED_VENDOR", "CANCELLED"],
};

export async function GET(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");

    const where = status ? { status: status.toUpperCase() } : {};

    const disputes = await prisma.dispute.findMany({
      where,
      include: {
        order: {
          include: {
            user: { select: { id: true, name: true, email: true } },
            store: { select: { id: true, name: true } },
            orderItems: { include: { product: { select: { name: true, images: true } } } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const filtered = disputes.filter(
      (d) => d.openedBy === userId || d.order.userId === userId || d.order.store.userId === userId
    );

    return NextResponse.json({ disputes: filtered }, { status: 200 });
  } catch (error) {
    console.error("Disputes fetch error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = checkRateLimit(`dispute:${ip}`, 5, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const body = await request.json();
    const { orderId, reason } = body;

    if (!orderId || !reason || !reason.trim()) {
      return NextResponse.json({ error: "orderId and reason are required" }, { status: 400 });
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { dispute: true },
    });

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const isBuyer = order.userId === userId;
    const isVendor = order.store.userId === userId;

    if (!isBuyer && !isVendor) {
      return NextResponse.json({ error: "You are not a party to this order" }, { status: 403 });
    }

    if (order.status === "REFUNDED" || order.status === "CANCELLED") {
      return NextResponse.json({ error: "Cannot dispute a closed order" }, { status: 400 });
    }

    if (order.dispute) {
      return NextResponse.json({ error: "A dispute already exists for this order" }, { status: 409 });
    }

    const dispute = await prisma.dispute.create({
      data: {
        orderId,
        openedBy: userId,
        reason: reason.trim(),
        status: "OPEN",
      },
      include: {
        order: {
          include: {
            user: { select: { id: true, name: true, email: true } },
            store: { select: { id: true, name: true } },
          },
        },
      },
    });

    await prisma.order.update({
      where: { id: orderId },
      data: { status: "DISPUTED" },
    });

    return NextResponse.json({ dispute }, { status: 201 });
  } catch (error) {
    console.error("Dispute creation error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = checkRateLimit(`dispute-update:${ip}`, 20, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const body = await request.json();
    const { disputeId, status, resolution } = body;

    if (!disputeId || !status) {
      return NextResponse.json({ error: "disputeId and status are required" }, { status: 400 });
    }

    const dispute = await prisma.dispute.findUnique({
      where: { id: disputeId },
      include: {
        order: {
          include: {
            store: { select: { userId: true } },
          },
        },
      },
    });

    if (!dispute) {
      return NextResponse.json({ error: "Dispute not found" }, { status: 404 });
    }

    const isAdmin = (await (await import("@clerk/nextjs/server")).auth()).sessionClaims?.email === process.env.ADMIN_EMAIL;
    const isVendor = dispute.order.store.userId === userId;

    if (!isAdmin && !isVendor && dispute.openedBy !== userId) {
      return NextResponse.json({ error: "You cannot modify this dispute" }, { status: 403 });
    }

    const newStatus = status.toUpperCase();
    const allowed = DISPUTE_TRANSITIONS[dispute.status] || [];

    if (!allowed.includes(newStatus)) {
      return NextResponse.json(
        { error: `Cannot transition from ${dispute.status} → ${newStatus}. Allowed: ${allowed.join(", ")}` },
        { status: 400 }
      );
    }

    const updated = await prisma.dispute.update({
      where: { id: disputeId },
      data: {
        status: newStatus,
        resolution: resolution || null,
        resolvedAt: ["RESOLVED_BUYER", "RESOLVED_VENDOR", "CANCELLED"].includes(newStatus) ? new Date() : null,
      },
      include: {
        order: {
          include: {
            user: { select: { name: true, email: true } },
            store: { select: { name: true } },
          },
        },
      },
    });

    if (newStatus === "RESOLVED_BUYER") {
      await prisma.order.update({
        where: { id: dispute.orderId },
        data: { status: "REFUNDED" },
      });
    } else if (newStatus === "RESOLVED_VENDOR") {
      await prisma.order.update({
        where: { id: dispute.orderId },
        data: { status: "COMPLETED" },
      });
    }

    return NextResponse.json({ dispute: updated }, { status: 200 });
  } catch (error) {
    console.error("Dispute update error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
