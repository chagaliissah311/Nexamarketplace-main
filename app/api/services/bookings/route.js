import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { createServiceBooking, getServiceBookings, updateServiceBooking } from "@/modules/service-bookings";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";
import { getCurrentAccessibleStore } from "@/modules/stores";

const log = logger.child({ route: "/api/services/bookings" });
function cleanText(value, max = 2000) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function GET(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const status = new URL(request.url).searchParams.get("status")?.toUpperCase();
  const store = await getCurrentAccessibleStore(userId, request);
  return NextResponse.json({ bookings: await getServiceBookings(userId, status, store?.id) });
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
    const booking = await createServiceBooking(userId, { ...body, productId, idempotencyKey });
    return NextResponse.json({ booking }, { status: 201 });
  } catch (error) {
    if (error.message === "SERVICE_UNAVAILABLE") return NextResponse.json({ error: "Service is unavailable" }, { status: 404 });
    if (error.message === "OWN_SERVICE") return NextResponse.json({ error: "You cannot request a quote for your own service" }, { status: 403 });
    if (["INVALID_EVENT_DATE", "BOOKING_INPUT_REQUIRED"].includes(error.message)) return NextResponse.json({ error: "Invalid booking request" }, { status: 400 });
    log.error({ err: error }, "Service booking creation failed");
    return NextResponse.json({ error: "Unable to create booking" }, { status: 500 });
  }
}

export async function PATCH(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json();
  const store = await getCurrentAccessibleStore(userId, request);
  let updated;
  try { updated = await updateServiceBooking(userId, body, store?.id); }
  catch (error) {
    if (error.message === "BOOKING_NOT_FOUND") return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    if (["FORBIDDEN", "SELLER_REQUIRED", "BUYER_REQUIRED"].includes(error.message)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (error.message === "PAYMENT_REQUIRES_RESOLUTION") return NextResponse.json({ error: "A payment is pending or received. Resolve the payment before cancelling." }, { status: 409 });
    if (["INVALID_TRANSITION", "BOOKING_STATE_CHANGED"].includes(error.message)) return NextResponse.json({ error: "Invalid or stale booking transition" }, { status: 409 });
    if (error.message === "INVALID_QUOTE") return NextResponse.json({ error: "A valid quotedAmount is required" }, { status: 400 });
    throw error;
  }
  return NextResponse.json({ booking: updated });
}
