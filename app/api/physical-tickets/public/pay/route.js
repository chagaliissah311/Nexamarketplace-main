import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";
import { initiatePhysicalTicketPayment } from "@/modules/ticketing";

export const dynamic = "force-dynamic";
const log = logger.child({ route: "/api/physical-tickets/public/pay" });

function disabled() {
  return process.env.PHYSICAL_TICKETS_ENABLED !== "true";
}

export async function POST(request) {
  if (disabled()) return NextResponse.json({ error: "Not found" }, { status: 404 });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const shortCode = typeof body?.shortCode === "string" ? body.shortCode.trim().toUpperCase() : "";
  const phone = typeof body?.phone === "string" ? body.phone.trim() : "";
  if (!/^CGT-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(shortCode) || !phone || phone.length > 32) {
    return NextResponse.json({ error: "Ticket and phone are required." }, { status: 400 });
  }

  const ip = request.headers.get("cf-connecting-ip")
    || request.headers.get("x-real-ip")
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
  try {
    const [ticketLimit, ipLimit] = await Promise.all([
      checkRateLimit(`physical-ticket-pay:${shortCode}`, 3, 10 * 60_000, { failClosed: true }),
      checkRateLimit(`physical-ticket-pay-ip:${ip}`, 20, 10 * 60_000, { failClosed: true }),
    ]);
    if (!ticketLimit.allowed || !ipLimit.allowed) {
      return NextResponse.json(
        { error: "Too many payment attempts. Try again later." },
        { status: ticketLimit.status || ipLimit.status || 429 },
      );
    }

    const origin = process.env.NEXT_PUBLIC_BASE_URL || process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
    const result = await initiatePhysicalTicketPayment({
      shortCode,
      phone,
      callbackUrl: `${new URL(origin).origin}/api/physical-tickets/payhero/callback`,
    });
    return NextResponse.json(result, { status: 202, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const statusByError = {
      PHYSICAL_TICKET_NOT_FOUND: 404,
      PHYSICAL_TICKET_NOT_AVAILABLE: 404,
      PHYSICAL_TICKET_ALREADY_PAID: 409,
      PHYSICAL_TICKET_VOID: 409,
      PHYSICAL_TICKET_NOT_PAY_FIRST: 404,
      PHYSICAL_TICKET_PAYMENT_PENDING: 409,
      PHYSICAL_TICKET_PRICE_INVALID: 409,
    };
    if (error.message.includes("valid Kenyan M-Pesa")) {
      return NextResponse.json({ error: "Enter a valid Kenyan M-Pesa number." }, { status: 400 });
    }
    if (error.message.includes("PayHero")) {
      return NextResponse.json({ error: "Payment is temporarily unavailable." }, { status: 503 });
    }
    if (statusByError[error.message]) {
      return NextResponse.json({ error: "This ticket cannot start a payment." }, { status: statusByError[error.message] });
    }
    log.error({ errorCode: error.code || "PAYMENT_INITIATION_FAILED" }, "Physical ticket payment initiation failed");
    return NextResponse.json({ error: "Payment could not be started. Try again later." }, { status: 503 });
  }
}
