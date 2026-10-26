import { createHash } from "node:crypto";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureAuthenticatedUser } from "@/lib/ensureAuthenticatedUser";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { normalizeAmbassadorCode } from "@/lib/ambassadorAttribution";
import { validateAmbassadorPromoCode } from "@/modules/ambassadors";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/ambassadors/promo/validate" });
const inputSchema = z.object({
  eventId: z.string().trim().min(1).max(128),
  code: z.string().trim().min(3).max(32),
  phone: z.string().max(32).optional(),
  attendeeEmail: z.string().max(320).optional(),
  attendeePhone: z.string().max(32).optional(),
});

export const dynamic = "force-dynamic";

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const parsed = inputSchema.safeParse(body);
  if (!parsed.success || !normalizeAmbassadorCode(parsed.data?.code)) {
    return NextResponse.json({ error: "Invalid promo code request" }, { status: 400 });
  }

  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const buyer = await ensureAuthenticatedUser(userId);

    const forwardedIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const ipHash = createHash("sha256").update(forwardedIp).digest("hex");
    const limit = await checkRateLimit(`ambassador-promo:${userId}:${ipHash}`, 10, 60_000, { failClosed: true });
    if (!limit.allowed) {
      const status = limit.status === 503 ? 503 : 429;
      return NextResponse.json(
        { error: status === 503 ? "Promo validation is temporarily unavailable" : "Too many code attempts" },
        { status },
      );
    }

    const result = await validateAmbassadorPromoCode({
      eventId: parsed.data.eventId,
      code: parsed.data.code,
      buyer: {
        userId,
        email: buyer?.email,
        phoneNumber: buyer?.phoneNumber,
        paymentPhone: parsed.data.phone,
        attendeeEmails: [parsed.data.attendeeEmail],
        attendeePhones: [parsed.data.attendeePhone],
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    log.error({ err: error }, "Ambassador promo validation failed");
    return NextResponse.json({ error: "Promo validation is temporarily unavailable" }, { status: 500 });
  }
}
