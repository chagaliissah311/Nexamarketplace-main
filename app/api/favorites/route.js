import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";
import { listFavorites, toggleFavorite } from "@/modules/favorites/index.js";

const log = logger.child({ route: "/api/favorites" });
const PAGE_SIZE = 24;
const CACHE_TTL = 30;

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`favorites:${userId}:${ip}`, 60, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } });
    }

    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const take = Math.min(parseInt(searchParams.get("limit") || String(PAGE_SIZE), 10), 100);

    const result = await listFavorites(userId, { cursor, take });

    log.info({ userId, count: result.favorites.length, hasMore: result.hasMore }, "Favorites fetched");

    return NextResponse.json(result, {
      headers: { "Cache-Control": `private, max-age=${CACHE_TTL}` },
    });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Favorites fetch error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`favorite-toggle:${userId}:${ip}`, 30, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } });
    }

    const body = await request.json();
    const { productId } = body;

    if (!productId) {
      return NextResponse.json({ error: "productId is required" }, { status: 400 });
    }

    const result = await toggleFavorite(userId, productId);
    return NextResponse.json(result, { status: result.favorited ? 201 : 200 });
  } catch (error) {
    if (error.message === "PRODUCT_NOT_FOUND") return NextResponse.json({ error: "Product not found" }, { status: 404 });
    log.error({ error: { message: error.message, stack: error.stack } }, "Favorite toggle error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
