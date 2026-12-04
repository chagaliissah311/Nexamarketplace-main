import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { verifyPhysicalTicketPaymentAttempt } from "@/modules/ticketing";

export const dynamic = "force-dynamic";

export async function POST(request) {
  if (process.env.PHYSICAL_TICKETS_ENABLED !== "true") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason }, { status: admin.userId ? 403 : 401 });
  }
  const limit = await checkRateLimit(`admin-physical-ticket-recheck:${admin.userId}`, 20, 60_000);
  if (!limit.allowed) return NextResponse.json({ error: "Too many requests." }, { status: 429 });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const attemptId = typeof body?.attemptId === "string" ? body.attemptId.trim() : "";
  if (!attemptId || attemptId.length > 128) {
    return NextResponse.json({ error: "Valid attemptId is required." }, { status: 400 });
  }
  try {
    const result = await verifyPhysicalTicketPaymentAttempt(attemptId);
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Unable to verify this payment right now." }, { status: 503 });
  }
}
