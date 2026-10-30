import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/adminAuth";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createAuditLog } from "@/modules/administration";
import { sendGuestTicketRecoveryToEmail } from "@/modules/orders";
import logger from "@/lib/logger";

export const dynamic = "force-dynamic";
const log = logger.child({ route: "/api/admin/orders/ticket-recovery" });
const requestSchema = z.object({
  orderId: z.string().trim().min(1).max(128),
  email: z.string().trim().email().max(320),
});

export async function POST(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: admin.userId ? 403 : 401 });
  }

  const limit = await checkRateLimit(`admin-ticket-recovery:${admin.userId}`, 10, 60_000, { failClosed: true });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Ticket recovery is temporarily unavailable. Please try again later." },
      { status: limit.status || 429 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid order and recipient email." }, { status: 400 });

  try {
    const configuredOrigin = process.env.NEXT_PUBLIC_BASE_URL || process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
    const result = await sendGuestTicketRecoveryToEmail({
      ...parsed.data,
      origin: new URL(configuredOrigin).origin,
    });
    await createAuditLog({
      userId: admin.userId,
      entityType: "ORDER",
      entityId: result.orderId,
      action: "GUEST_TICKET_RECOVERY_SENT",
      details: { recipient: result.recipient },
      ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });
    return NextResponse.json({ success: true, message: `Recovery link sent to ${result.recipient}.` });
  } catch (error) {
    const knownErrors = {
      ORDER_NOT_FOUND: [404, "Order not found."],
      ORDER_NOT_ELIGIBLE_FOR_TICKET_RECOVERY: [409, "This order is not paid and eligible for ticket recovery."],
      ORDER_NOT_GUEST_TICKET_ORDER: [409, "This order is not a guest ticket purchase."],
      GUEST_TICKET_ACCESS_EXPIRED: [409, "This guest checkout has expired and cannot be recovered."],
      GUEST_TICKET_ACCESS_CHANGED: [409, "The recovery link changed. Refresh the order and try again."],
      GUEST_TICKET_ACCESS_EMAIL_UNAVAILABLE: [503, "Ticket recovery email could not be sent. Please try again later."],
    };
    const known = knownErrors[error.message];
    if (known) return NextResponse.json({ error: known[1] }, { status: known[0] });
    log.error({ err: error, adminId: admin.userId }, "Admin guest ticket recovery email failed");
    return NextResponse.json({ error: "Unable to send ticket recovery email." }, { status: 500 });
  }
}
