import { getOwnedAvailability, updateOwnedAvailability } from "@/modules/bookings";
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import logger from "@/lib/logger";
import { buildAvailabilityCalendar } from "@/lib/availability";
import { getCurrentAccessibleStore } from "@/modules/stores";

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

    const store = await getCurrentAccessibleStore(userId, request);
    if (!store) return NextResponse.json({ error: "Store not found or access denied" }, { status: 403 });
    const product = await getOwnedAvailability(productId, store.id);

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

    const store = await getCurrentAccessibleStore(userId, request);
    if (!store) return NextResponse.json({ error: "Store not found or access denied" }, { status: 403 });
    const result = await updateOwnedAvailability(productId, store.id, userId, date, isBusy);
    if (result.reason === "NOT_FOUND") return NextResponse.json({ error: "Product not found" }, { status: 404 });
    if (result.reason === "BOOKED") {
      return NextResponse.json({ error: "Cannot mark a booked date as busy" }, { status: 409 });
    }
    if (result.removed) {
      return NextResponse.json({ success: true, removed: true }, { status: 200 });
    }
    if (result.updated) {
      return NextResponse.json({ success: true, updated: true }, { status: 200 });
    }
    return NextResponse.json({ success: true }, { status: 201 });
  } catch (error) {
    log.error({ err: error }, "Availability update failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
