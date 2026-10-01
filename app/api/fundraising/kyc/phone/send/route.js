import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { sendFundraisingKycPhoneCode } from "@/modules/fundraising";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const rateLimitPrefix = process.env.SMS_PROVIDER === "onscreen" ? "fundraising-kyc-phone-onscreen" : "fundraising-kyc-phone";
  const limit = await checkRateLimit(`${rateLimitPrefix}:${userId}`, 3, 60 * 60_000, { failClosed: true });
  if (!limit.allowed) return NextResponse.json({ error: "Phone verification is temporarily unavailable or rate-limited" }, { status: limit.status || 429 });
  try {
    const body = await request.json();
    const result = await sendFundraisingKycPhoneCode(userId, body.phone);
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const status = error.message === "INVALID_MPESA_PHONE" ? 400 : 503;
    return NextResponse.json({ error: status === 400 ? "Enter a valid Kenyan phone number" : "Phone verification is temporarily unavailable" }, { status });
  }
}