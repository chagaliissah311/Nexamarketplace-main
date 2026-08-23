import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createViewingRequest } from "@/services/rental-booking.service";
import { notifyRentalBookingCreated } from "@/services/notification.service";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/store/rentals/book" });

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`rental-book:${userId}:${ip}`, 10, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429 });

    const body = await request.json();
    const { rentalId, phone, preferredDate, notes, paymentMethod = "PESAPAL" } = body;

    if (!rentalId || !phone) return NextResponse.json({ error: "rentalId and phone are required" }, { status: 400 });

    const { order, viewingFee } = await createViewingRequest(userId, rentalId, phone, preferredDate, notes, paymentMethod);
    await notifyRentalBookingCreated(order.id, userId, order.storeId);

    /*
    // Auto-STK push removed: we now initiate MPESA prompts only after the vendor
    // marks a viewing as completed (handled in app/api/store/orders/route.js).
    // If you want to re-enable server-side auto-approvals, set AUTO_APPROVE_VIEWINGS
    // and ensure INTERNAL_SERVICE_SECRET is configured. The previous behavior was:
    // let stkResult = null;
    // const autoApprove = process.env.AUTO_APPROVE_VIEWINGS === 'true';
    // if (autoApprove && viewingFee > 0) { ... }
    */

    log.info({ userId, rentalId, orderId: order.id }, "Viewing booking request created (STK push disabled on creation)");
    // Bookings now always require vendor approval; payment prompt occurs after viewing completion
    return NextResponse.json({ message: "Viewing booking request created", order, requiresApproval: true });
  } catch (error) {
    if (error.message === "Rental not found") return NextResponse.json({ error: "Rental not found" }, { status: 404 });
    if (error.message.includes("not available")) return NextResponse.json({ error: "Rental is not available" }, { status: 400 });
    if (error.message.includes("your own property")) return NextResponse.json({ error: "Cannot book your own property" }, { status: 403 });
    log.error({ error: { message: error.message, stack: error.stack } }, "Rental booking error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
