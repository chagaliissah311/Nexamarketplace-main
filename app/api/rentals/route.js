import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { listPublicRentals } from "@/modules/rentals/index.js";
import redis from "@/lib/redisClient";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/rentals" });
const CACHE_TTL = 30;
const PAGE_SIZE = 24;
const CACHE_PREFIX = "cache:rentals:";

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`rentals:${ip}`, 120, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } });
    }

    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get("page") || "1", 10);
    const versionValue = await redis.get(`${CACHE_PREFIX}version`);
    const version = Number.isSafeInteger(Number(versionValue)) && Number(versionValue) >= 0 ? Number(versionValue) : 0;
    const cacheKey = `${CACHE_PREFIX}v${version}:${page}`;

    try {
      const cached = await redis.get(cacheKey);
      if (cached) {
        log.info({ cacheKey, event: "hit" }, "Rentals served from cache");
        return NextResponse.json(cached, {
          headers: { "X-Cache": "HIT", "Cache-Control": `public, max-age=${CACHE_TTL}` },
        });
      }
    } catch {}

    const data = await listPublicRentals(page, PAGE_SIZE);

    try { await redis.setex(cacheKey, CACHE_TTL, data); } catch {}

    return NextResponse.json(data, {
      status: 200,
      headers: { "X-Cache": "MISS", "Cache-Control": `public, max-age=${CACHE_TTL}` },
    });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Rentals fetch error");
    return NextResponse.json({ rentals: [], error: "Internal Server Error" }, { status: 500 });
  }
}
