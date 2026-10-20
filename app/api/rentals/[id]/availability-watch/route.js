import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { upsertAvailabilityWatch } from "@/modules/rentals";

export async function POST(request, { params }) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Sign in to get availability updates." }, { status: 401 });
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Origin check failed" }, { status: 403 });
  }
  const limit = await checkRateLimit(`rental-availability-watch:${userId}`, 10, 60_000);
  if (!limit.allowed) return NextResponse.json({ error: "Please wait before trying again." }, { status: 429 });
  const { id } = await params;
  const result = await upsertAvailabilityWatch(userId, id);
  if (!result.ok) {
    const status = result.reason === "NOT_FOUND" ? 404 : 409;
    const error = result.reason === "ALREADY_AVAILABLE" ? "This listing is currently available." : "Rental listing not found.";
    return NextResponse.json({ error }, { status });
  }
  return NextResponse.json({ ok: true, message: "We’ll notify you when units are available." });
}
