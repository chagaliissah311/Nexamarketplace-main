import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";
import { recoverGuestTicketAccess } from "@/modules/orders";
import { notifyAdminsOfGuestTicketRecovery } from "@/modules/notifications";

export const dynamic = "force-dynamic";
const log = logger.child({ route: "/api/guest/tickets/recover" });
const GENERIC_RESPONSE = {
  message: "If an active ticket checkout matches that email, a fresh private link will be sent.",
};

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email || email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid checkout email address." }, { status: 400 });
  }

  const ip = (request.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
  const emailKey = createHash("sha256").update(email).digest("hex").slice(0, 24);
  try {
    const [ipLimit, emailLimit] = await Promise.all([
      checkRateLimit(`guest-ticket-recovery:ip:${ip}`, 5, 60 * 60 * 1000, { failClosed: true }),
      checkRateLimit(`guest-ticket-recovery:email:${emailKey}`, 3, 60 * 60 * 1000, { failClosed: true }),
    ]);
    if (!ipLimit.allowed || !emailLimit.allowed) {
      const status = ipLimit.status === 503 || emailLimit.status === 503 ? 503 : 429;
      return NextResponse.json({ error: "Too many recovery requests. Please try again later." }, { status });
    }

    const origin = process.env.NEXT_PUBLIC_BASE_URL || process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
    const recovery = await recoverGuestTicketAccess(email, new URL(origin).origin);
    if (recovery.sentCount > 0) {
      try {
        await notifyAdminsOfGuestTicketRecovery(email);
      } catch (notificationError) {
        log.error({ err: notificationError }, "Failed to notify admins about guest ticket recovery request");
      }
    }
    return NextResponse.json(GENERIC_RESPONSE, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    log.error({ err: error }, "Guest ticket access recovery failed");
    if (error?.message === "GUEST_TICKET_ACCESS_EMAIL_UNAVAILABLE") {
      return NextResponse.json({ error: "Ticket recovery email is temporarily unavailable. Please contact event support." }, { status: 503 });
    }
    return NextResponse.json({ error: "Unable to send a recovery link right now. Please try again later." }, { status: 503 });
  }
}
