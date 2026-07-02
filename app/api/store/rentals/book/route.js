import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createViewingRequest } from "@/services/rental-booking.service";
import { notifyRentalBookingCreated } from "@/services/notification.service";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/store/rentals/book" });

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`rental-book:${userId}:${ip}`, 10, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429 });

    const body = await request.json();
    const { rentalId, phone, preferredDate, notes } = body;

    if (!rentalId || !phone) return NextResponse.json({ error: "rentalId and phone are required" }, { status: 400 });

    const { order, viewingFee } = await createViewingRequest(userId, rentalId, phone, preferredDate, notes);
    await notifyRentalBookingCreated(order.id, userId, order.storeId);

    // If configured, attempt an immediate STK push so the buyer receives the MPESA prompt.
    // Controlled by AUTO_APPROVE_VIEWINGS and requires INTERNAL_SERVICE_SECRET to be set.
    let stkResult = null;
    const autoApprove = process.env.AUTO_APPROVE_VIEWINGS === 'true';
    if (autoApprove && viewingFee > 0) {
      try {
        const internalUrl = process.env.INTERNAL_ORIGIN || process.env.NEXT_PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 3000}`;
        const res = await fetch(`${internalUrl}/api/stkpush`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-service-secret': process.env.INTERNAL_SERVICE_SECRET || '',
            'x-user-id': userId,
          },
          body: JSON.stringify({ amount: viewingFee, phone, orderId: order.id }),
        });
        try {
          stkResult = await res.json();
        } catch (e) {
          stkResult = { success: false, error: 'Invalid STK push response' };
        }
      } catch (err) {
        log.warn({ err }, 'Auto STK push failed');
        stkResult = { success: false, error: err?.message || 'STK request failed' };
      }
    }

    log.info({ userId, rentalId, orderId: order.id, autoApprove, stkResult }, "Viewing booking request created");
    return NextResponse.json({ message: "Viewing booking request created", order, requiresApproval: !(autoApprove && stkResult?.success), stkResult });
  } catch (error) {
    if (error.message === "Rental not found") return NextResponse.json({ error: error.message }, { status: 404 });
    if (error.message.includes("not available")) return NextResponse.json({ error: error.message }, { status: 400 });
    if (error.message.includes("your own property")) return NextResponse.json({ error: error.message }, { status: 403 });
    log.error({ error: { message: error.message, stack: error.stack } }, "Rental booking error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
