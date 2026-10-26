import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { findActiveReferralAssignment, recordReferralClick } from "@/modules/ambassadors";
import {
  AMBASSADOR_REFERRAL_COOKIE,
  AMBASSADOR_REFERRAL_TTL_SECONDS,
  hashReferralRequestValue,
  normalizeAmbassadorCode,
  signAmbassadorReferral,
} from "@/lib/ambassadorAttribution";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/ambassadors/referral-capture" });
const referralSchema = z.object({
  eventSlug: z.string().trim().min(1).max(160),
  referralCode: z.string().trim().min(3).max(32),
});

export const dynamic = "force-dynamic";

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const parsed = referralSchema.safeParse(body);
  const code = normalizeAmbassadorCode(parsed.success ? parsed.data.referralCode : "");
  if (!parsed.success || !code) return NextResponse.json({ valid: false });

  try {
    const forwardedIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const ipHash = hashReferralRequestValue(forwardedIp);
    const requestLimit = await checkRateLimit(`ambassador-referral:${ipHash}`, 30, 60_000);
    if (process.env.NODE_ENV === "production" && requestLimit.degraded) {
      log.warn({ eventSlug: parsed.data.eventSlug }, "Referral capture rate limiting is degraded; preserving attribution");
    }
    if (!requestLimit.allowed) return NextResponse.json({ valid: false });

    const assignment = await findActiveReferralAssignment({ eventSlug: parsed.data.eventSlug, referralCode: code });
    if (!assignment) return NextResponse.json({ valid: false });

    const token = signAmbassadorReferral({ code, eventId: assignment.eventId });
    const cookieStore = await cookies();
    // Replacing the cookie on each valid capture makes the last valid click win.
    cookieStore.set(AMBASSADOR_REFERRAL_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: AMBASSADOR_REFERRAL_TTL_SECONDS,
    });

    try {
      const userAgent = request.headers.get("user-agent") || "";
      const clickLimit = await checkRateLimit(
        `ambassador-click:${assignment.ambassadorId}:${ipHash}`,
        20,
        60_000,
        { failClosed: true },
      );
      if (clickLimit.allowed) {
        await recordReferralClick({
          ambassadorId: assignment.ambassadorId,
          eventId: assignment.eventId,
          ipHash,
          userAgentHash: hashReferralRequestValue(userAgent),
        });
      }
    } catch (error) {
      log.warn({ err: error, eventId: assignment.eventId }, "Referral click analytics could not be recorded");
    }

    return NextResponse.json({ valid: true, token });
  } catch (error) {
    log.error({ err: error }, "Ambassador referral capture failed");
    return NextResponse.json({ error: "Referral could not be recorded" }, { status: 500 });
  }
}
