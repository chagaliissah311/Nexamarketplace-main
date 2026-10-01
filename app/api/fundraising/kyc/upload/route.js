import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createKycUploadUrl } from "@/lib/kycStorage";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limit = await checkRateLimit(`fundraising-kyc-upload:${userId}`, 12, 60 * 60_000, { failClosed: true });
  if (!limit.allowed) return NextResponse.json({ error: "Private upload is temporarily unavailable or rate-limited" }, { status: limit.status || 429 });
  try {
    const body = await request.json();
    const result = await createKycUploadUrl(userId, body.kind, body.contentType, Number(body.size));
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const status = error.message.startsWith("INVALID_") ? 400 : 503;
    return NextResponse.json({ error: status === 400 ? "Check the document type and file size" : "Private upload is temporarily unavailable" }, { status });
  }
}