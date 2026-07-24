import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import logger from "@/lib/logger";
import { buildAvailabilityCalendar } from "@/lib/availability";

const log = logger.child({ route: "/api/store/availability" });

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const productId = searchParams.get("productId");
    const startDate = searchParams.get("startDate") || new Date().toISOString();
    const days = Number(searchParams.get("days") || 14);

    if (!productId) {
      return NextResponse.json({ error: "productId is required" }, { status: 400 });
    }

    const product = await prisma.product.findFirst({
      where: { id: productId, store: { userId } },
      include: { bookingSlots: { orderBy: { startDate: "asc" } } },
    });

    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const availabilityBlocks = (product.bookingSlots || []).filter((slot) => slot.note === "availability:busy").map((slot) => ({ date: slot.startDate, isBusy: true, note: slot.note }));
    const availabilityDays = buildAvailabilityCalendar({
      availabilityBlocks,
      bookingSlots: product.bookingSlots || [],
      startDate,
      days,
    });

    return NextResponse.json({
      productId,
      availabilityDays,
      startDate,
      days,
    }, { status: 200 });
  } catch (error) {
    log.error({ err: error }, "Availability fetch failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { productId, date, isBusy } = body;

    if (!productId || !date) {
      return NextResponse.json({ error: "productId and date are required" }, { status: 400 });
    }

    const product = await prisma.product.findFirst({
      where: { id: productId, store: { userId } },
    });

    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const normalizedDate = new Date(date);
    const marker = await prisma.bookingSlot.findFirst({
      where: {
        productId,
        note: "availability:busy",
        startDate: { lte: normalizedDate },
        endDate: { gt: normalizedDate },
      },
    });

    const existingBooking = await prisma.bookingSlot.findFirst({
      where: {
        productId,
        note: { not: "availability:busy" },
        startDate: { lte: normalizedDate },
        endDate: { gt: normalizedDate },
      },
    });

    if (existingBooking && isBusy) {
      return NextResponse.json({ error: "Cannot mark a booked date as busy" }, { status: 409 });
    }

    if (!isBusy) {
      if (marker) {
        await prisma.bookingSlot.delete({ where: { id: marker.id } });
      }
      return NextResponse.json({ success: true, removed: true }, { status: 200 });
    }

    if (marker) {
      await prisma.bookingSlot.update({
        where: { id: marker.id },
        data: { startDate: normalizedDate, endDate: new Date(normalizedDate.getTime() + 24 * 60 * 60 * 1000) },
      });
      return NextResponse.json({ success: true, updated: true }, { status: 200 });
    }

    await prisma.bookingSlot.create({
      data: {
        productId,
        buyerId: userId,
        startDate: normalizedDate,
        endDate: new Date(normalizedDate.getTime() + 24 * 60 * 60 * 1000),
        note: "availability:busy",
        status: "PENDING",
      },
    });

    return NextResponse.json({ success: true }, { status: 201 });
  } catch (error) {
    log.error({ err: error }, "Availability update failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
