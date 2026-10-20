import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { listRequiredStayRefunds, markStayRefundCompleted } from "@/modules/stays";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: admin.userId ? 403 : 401 });
  try {
    const limit = new URL(request.url).searchParams.get("limit");
    const refunds = await listRequiredStayRefunds({ take: limit || 100 });
    return NextResponse.json({ refunds });
  } catch {
    return NextResponse.json({ error: "Unable to load stay refunds" }, { status: 500 });
  }
}

export async function POST(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: admin.userId ? 403 : 401 });
  const rateLimit = await checkRateLimit(`admin-stay-refund:${admin.userId}`, 20, 60_000, { failClosed: true });
  if (!rateLimit.allowed) return NextResponse.json({ error: rateLimit.status === 503 ? "Refund actions are temporarily unavailable" : "Too many refund actions" }, { status: rateLimit.status || 429 });
  let body;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request" }, { status: 400 }); }
  try {
    const refund = await markStayRefundCompleted({ ...body, adminId: admin.userId });
    return NextResponse.json({ success: true, refund });
  } catch (error) {
    if (error.message === "REFUND_NOT_REQUIRED") return NextResponse.json({ error: "This refund is no longer required" }, { status: 409 });
    if (error.message === "REFUND_FIELDS_REQUIRED") return NextResponse.json({ error: "Enter the completed provider reference and an audit note of at least 8 characters" }, { status: 400 });
    return NextResponse.json({ error: "Unable to record stay refund" }, { status: 500 });
  }
}
