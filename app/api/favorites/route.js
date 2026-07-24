import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";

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

    const rows = await prisma.favorite.findMany({
      where: { userId },
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      orderBy: { id: "desc" },
      include: {
        product: {
          include: {
            store: { select: { id: true, name: true, username: true } },
            rating: true,
          },
        },
      },
    });

    const hasMore = rows.length > take;
    if (hasMore) rows.pop();
    const nextCursor = hasMore ? rows[take - 1].id : null;

    log.info({ userId, count: rows.length, hasMore }, "Favorites fetched");

    return NextResponse.json({ favorites: rows, nextCursor, hasMore, pageSize: take }, {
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

    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const existing = await prisma.favorite.findUnique({
      where: { userId_productId: { userId, productId } },
    });

    if (existing) {
      await prisma.favorite.delete({ where: { id: existing.id } });
      return NextResponse.json({ favorited: false }, { status: 200 });
    }

    const favorite = await prisma.favorite.create({ data: { userId, productId } });
    return NextResponse.json({ favorited: true, favorite }, { status: 201 });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Favorite toggle error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
