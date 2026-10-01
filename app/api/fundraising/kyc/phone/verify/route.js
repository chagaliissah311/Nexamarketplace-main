import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { verifyFundraisingKycPhoneCode } from "@/modules/fundraising";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limit = await checkRateLimit(`fundraising-kyc-phone-verify:${userId}`, 12, 60_000, { failClosed: true });
  if (!limit.allowed) return NextResponse.json({ error: "Phone verification is temporarily unavailable or rate-limited" }, { status: limit.status || 429 });
  try {
    const body = await request.json();
    const result = await verifyFundraisingKycPhoneCode(userId, body.phone, body.code);
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error.message === "KYC_OTP_EXPIRED" || error.message === "KYC_OTP_ATTEMPTS_EXCEEDED") {
      return NextResponse.json({ error: "The verification code expired or reached its attempt limit. Request a new code." }, { status: 410 });
    }
    if (error.message === "INVALID_MPESA_PHONE") return NextResponse.json({ error: "Enter a valid Kenyan phone number" }, { status: 400 });
    if (error.message === "INVALID_KYC_OTP") return NextResponse.json({ error: "Enter the six-digit verification code" }, { status: 400 });
    return NextResponse.json({ error: "Phone verification is temporarily unavailable" }, { status: 503 });
  }
}