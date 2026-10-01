import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { getCreatorFundraisingKyc, submitCreatorFundraisingKyc } from "@/modules/fundraising";

export const dynamic = "force-dynamic";

export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limit = await checkRateLimit(`fundraising-kyc-read:${userId}`, 60, 60_000, { failClosed: true });
  if (!limit.allowed) return NextResponse.json({ error: "KYC service is temporarily unavailable or rate-limited" }, { status: limit.status || 429 });
  return NextResponse.json({ submission: await getCreatorFundraisingKyc(userId) }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limit = await checkRateLimit(`fundraising-kyc-submit:${userId}`, 3, 60 * 60_000, { failClosed: true });
  if (!limit.allowed) return NextResponse.json({ error: "KYC service is temporarily unavailable or rate-limited" }, { status: limit.status || 429 });
  try {
    const body = await request.json();
    const submission = await submitCreatorFundraisingKyc(userId, body);
    return NextResponse.json({ submission }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error.name === "ZodError") return NextResponse.json({ error: "Invalid KYC submission" }, { status: 400 });
    if (["KYC_ALREADY_PENDING", "KYC_ALREADY_APPROVED"].includes(error.message)) return NextResponse.json({ error: error.message }, { status: 409 });
    if (error.message === "KYC_PHONE_NOT_VERIFIED") return NextResponse.json({ error: "Verify your phone number before submitting" }, { status: 400 });
    if (error.message.startsWith("KYC_") || error.message.startsWith("INVALID_")) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ error: "Unable to submit KYC" }, { status: 500 });
  }
}