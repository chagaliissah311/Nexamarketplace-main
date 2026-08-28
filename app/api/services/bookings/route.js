import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/services/bookings" });
const ALLOWED_TRANSITIONS = {
  INQUIRY: ["QUOTED", "CANCELLED"],
  QUOTED: ["ACCEPTED", "CANCELLED"],
  ACCEPTED: ["DEPOSIT_PENDING", "CANCELLED"],
  DEPOSIT_PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["DELIVERED", "DISPUTED"],
  DELIVERED: ["COMPLETED", "DISPUTED"],
  COMPLETED: [], CANCELLED: [], DISPUTED: [],
};

function cleanText(value, max = 2000) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function GET(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const status = new URL(request.url).searchParams.get("status")?.toUpperCase();
  const bookings = await prisma.serviceBooking.findMany({
    where: {
      OR: [{ buyerId: userId }, { sellerId: userId }],
      ...(status ? { status } : {}),
    },
    take: 50,
    orderBy: { createdAt: "desc" },
    include: {
      product: { select: { id: true, name: true, images: true } },
      store: { select: { id: true, name: true } },
      milestones: { orderBy: { createdAt: "asc" } },
    },
  });
  return NextResponse.json({
    bookings: bookings.map((booking) => ({
      ...booking,
      viewerRole: booking.buyerId === userId ? "BUYER" : "SELLER",
    })),
  });
}

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`service-booking:${userId}:${ip}`, 10, 60_000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const body = await request.json();
    const productId = cleanText(body.productId, 100);
    const idempotencyKey = cleanText(request.headers.get("idempotency-key") || body.idempotencyKey, 120);
    if (!productId || !idempotencyKey) {
      return NextResponse.json({ error: "productId and Idempotency-Key are required" }, { status: 400 });
    }
    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: { store: { select: { id: true, userId: true, isActive: true } } },
    });
    if (!product?.store?.isActive || product.category === "KENYAN_RENTAL_HOUSES" || product.type !== "IN_PERSON_SESSION" || !product.isCustomService) {
      return NextResponse.json({ error: "Service is unavailable" }, { status: 404 });
    }
    if (product.store.userId === userId) return NextResponse.json({ error: "You cannot book your own service" }, { status: 400 });

    const eventDate = body.eventDate ? new Date(body.eventDate) : null;
    if (eventDate && (Number.isNaN(eventDate.getTime()) || eventDate <= new Date())) {
      return NextResponse.json({ error: "eventDate must be in the future" }, { status: 400 });
    }
    const booking = await prisma.serviceBooking.upsert({
      where: { idempotencyKey },
      update: {},
      create: {
        productId,
        storeId: product.store.id,
        buyerId: userId,
        sellerId: product.store.userId,
        eventDate,
        durationMinutes: body.durationMinutes ? Math.min(10080, Math.max(30, Number(body.durationMinutes))) : null,
        location: cleanText(body.location, 300) || null,
        requirements: cleanText(body.requirements) || null,
        cancellationPolicy: "Cancellation terms must be accepted before deposit payment.",
        idempotencyKey,
      },
    });
    return NextResponse.json({ booking }, { status: 201 });
  } catch (error) {
    log.error({ err: error }, "Service booking creation failed");
    return NextResponse.json({ error: "Unable to create booking" }, { status: 500 });
  }
}

export async function PATCH(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json();
  const booking = await prisma.serviceBooking.findUnique({ where: { id: cleanText(body.bookingId, 100) } });
  if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  if (booking.buyerId !== userId && booking.sellerId !== userId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const nextStatus = cleanText(body.status, 40).toUpperCase();
  if (!ALLOWED_TRANSITIONS[booking.status]?.includes(nextStatus)) {
    return NextResponse.json({ error: `Invalid transition from ${booking.status} to ${nextStatus}` }, { status: 409 });
  }
  const sellerOnly = ["QUOTED", "DEPOSIT_PENDING", "IN_PROGRESS", "DELIVERED"];
  const buyerOnly = ["ACCEPTED", "COMPLETED"];
  if (sellerOnly.includes(nextStatus) && booking.sellerId !== userId) return NextResponse.json({ error: "Seller action required" }, { status: 403 });
  if (buyerOnly.includes(nextStatus) && booking.buyerId !== userId) return NextResponse.json({ error: "Buyer action required" }, { status: 403 });

  const quotedAmount = body.quotedAmount == null ? undefined : Number(body.quotedAmount);
  if (nextStatus === "QUOTED" && (!Number.isFinite(quotedAmount) || quotedAmount <= 0)) {
    return NextResponse.json({ error: "A valid quotedAmount is required" }, { status: 400 });
  }
  const updated = await prisma.serviceBooking.update({
    where: { id: booking.id },
    data: {
      status: nextStatus,
      ...(quotedAmount !== undefined ? { quotedAmount } : {}),
      ...(nextStatus === "ACCEPTED" ? { acceptedAt: new Date() } : {}),
      ...(nextStatus === "COMPLETED" ? { completedAt: new Date() } : {}),
    },
  });
  return NextResponse.json({ booking: updated });
}
