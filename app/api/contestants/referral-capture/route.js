import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { CONTESTANT_REFERRAL_COOKIE, CONTESTANT_REFERRAL_TTL_SECONDS, hashContestantReferralRequestValue, signContestantReferral } from "@/lib/contestantAttribution";
import { findActiveContestantReferral } from "@/modules/contestants";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/contestants/referral-capture" });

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
    return NextResponse.json({ valid: false }, { status: 400 });
  }

  const parsed = referralSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ valid: false });

  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const limit = await checkRateLimit(`contestant-referral:${hashContestantReferralRequestValue(ip)}`, 30, 60_000);
    if (!limit.allowed) return NextResponse.json({ valid: false });

    const contestant = await findActiveContestantReferral(parsed.data);
    if (!contestant) return NextResponse.json({ valid: false });

    const token = signContestantReferral({
      contestantId: contestant.id,
      code: contestant.referralCode,
      eventId: contestant.eventId,
    });
    const cookieStore = await cookies();
    cookieStore.set(CONTESTANT_REFERRAL_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: CONTESTANT_REFERRAL_TTL_SECONDS,
    });
    return NextResponse.json({ valid: true, token });
  } catch (error) {
    log.error({ err: error }, "Contestant referral capture failed");
    return NextResponse.json({ error: "Contestant referral could not be recorded" }, { status: 503 });
  }
}
