import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { requireAdmin } from "@/lib/adminAuth";
import { findProducts } from "@/services/product.service";
import { invalidateCacheTag } from "@/lib/cache";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/admin/products" });
const PAGE_SIZE = 50;

export async function GET(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`admin-products:${ip}`, 60, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } });
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");
    const category = searchParams.get("category");
    const filterStoreId = searchParams.get("storeId");
    const cursor = searchParams.get("cursor");
    const take = Math.min(parseInt(searchParams.get("limit") || String(PAGE_SIZE), 10), 100);

    const result = await findProducts({ type, category, storeId: filterStoreId, role: "ADMIN", userId: admin.userId, cursor, take });

    log.info({ role: "ADMIN", count: result.products.length, hasMore: result.hasMore }, "Products fetched");
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Products GET error");
    return NextResponse.json({ error: error?.message || "Internal Server Error" }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`admin-products:${ip}`, 60, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } });
    }

    const body = await request.json();
    const { productId, isAvailable } = body || {};

    if (!productId || typeof isAvailable !== "boolean") {
      return NextResponse.json({ error: "Missing or invalid product update data" }, { status: 400 });
    }

    const updatedProduct = await prisma.product.update({
      where: { id: productId },
      data: { isAvailable },
    });

    try {
      await invalidateCacheTag("cache:products:keys");
      if (updatedProduct.storeId) {
        await invalidateCacheTag(`cache:store-products:${updatedProduct.storeId}:keys`);
      }
    } catch (cacheError) {
      log.warn({ error: cacheError?.message }, "Failed to invalidate caches after product update");
    }

    return NextResponse.json({ product: updatedProduct }, { status: 200 });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Products PATCH error");
    return NextResponse.json({ error: error?.message || "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`admin-products:${ip}`, 30, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } });
    }

    const body = await request.json();
    const { productId } = body || {};
    if (!productId) {
      return NextResponse.json({ error: "Missing productId" }, { status: 400 });
    }

    const existingProduct = await prisma.product.findUnique({ where: { id: productId } });
    if (!existingProduct) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    await prisma.product.delete({ where: { id: productId } });

    try {
      await invalidateCacheTag("cache:products:keys");
      if (existingProduct.storeId) {
        await invalidateCacheTag(`cache:store-products:${existingProduct.storeId}:keys`);
      }
    } catch (cacheError) {
      log.warn({ error: cacheError?.message }, "Failed to invalidate caches after product delete");
    }

    return NextResponse.json({ message: "Product deleted" }, { status: 200 });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Products DELETE error");
    return NextResponse.json({ error: error?.message || "Internal Server Error" }, { status: 500 });
  }
}
