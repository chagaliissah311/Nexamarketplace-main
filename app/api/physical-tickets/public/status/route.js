import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { getPhysicalTicketPublicSummary } from "@/modules/ticketing";

export const dynamic = "force-dynamic";

export async function GET(request) {
  if (process.env.PHYSICAL_TICKETS_ENABLED !== "true") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const shortCode = new URL(request.url).searchParams.get("code")?.trim().toUpperCase();
  if (!/^CGT-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(shortCode || "")) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }

  const ip = request.headers.get("cf-connecting-ip")
    || request.headers.get("x-real-ip")
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
  const limit = await checkRateLimit(`physical-ticket-status:${shortCode}:${ip}`, 40, 60_000, { failClosed: true });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: limit.status || 429, headers: { "Cache-Control": "no-store" } },
    );
  }

  const ticket = await getPhysicalTicketPublicSummary(shortCode);
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  return NextResponse.json({
    status: ticket.isVoided ? "VOID" : ticket.paymentStatus,
  }, { headers: { "Cache-Control": "no-store" } });
}
