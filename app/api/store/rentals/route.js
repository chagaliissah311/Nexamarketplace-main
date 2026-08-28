import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { findRentalsForStore, createRental, updateRentalAvailability } from "@/modules/rentals/index.js";
import prisma from "@/lib/prisma";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/store/rentals" });

export async function GET(request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`store-rentals:${userId}:${ip}`, 60, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429 });

    const store = await prisma.store.findFirst({ where: { userId } });
    if (!store) return NextResponse.json({ rentals: [] }, { status: 200 });

    const rentals = await findRentalsForStore(store.id);
    log.info({ userId, storeId: store.id, count: rentals.length }, "Rentals fetched");
    return NextResponse.json({ rentals });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Store rentals error");
    return NextResponse.json({ error: "Failed to load rentals" }, { status: 500 });
  }
}

const MAX_FILES = 5;
function trustedImageUrl(value) {
  try {
    const url = new URL(String(value));
    return url.protocol === "https:" && url.hostname === "ik.imagekit.io" && url.href.length <= 2048 ? url.href : null;
  } catch { return null; }
}

function validateCsrfToken(request) {
  const headerToken = request.headers.get('x-csrf-token');
  const formToken = request.headers.get('x-csrf-token-form');
  const csrfToken = headerToken || formToken;
  const csrfSecret = process.env.CSRF_SECRET || '';

  if (csrfToken && csrfSecret && csrfToken === csrfSecret) return true;

  const origin = request.headers.get('origin') || '';
  const referer = request.headers.get('referer') || '';
  const requestOrigin = new URL(request.url).origin;
  if (origin && origin === requestOrigin) return true;
  if (referer && referer.startsWith(requestOrigin)) return true;
  return false;
}

export async function POST(request) {
  try {
    const requestId = crypto?.randomUUID?.() || Date.now().toString();
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // CSRF protection (defense-in-depth; proxy middleware also validates)
    if (!validateCsrfToken(request)) {
      logger.warn({ route: '/api/store/rentals', requestId, userId }, 'CSRF token validation failed');
      return NextResponse.json({ error: 'CSRF token validation failed' }, { status: 403 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`store-rentals-create:${userId}:${ip}`, 10, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429 });

    if (!request.headers.get("content-type")?.includes("application/json")) {
      return NextResponse.json({ error: "Upload images directly, then submit JSON metadata" }, { status: 415 });
    }
    const body = await request.json();
    const name = String(body.name || "").trim();
    const description = String(body.description || "").trim();
    const location = String(body.location || "").trim();
    const price = Number(body.price || 0);
    const bedrooms = body.bedrooms ? Number(body.bedrooms) : null;
    const bathrooms = body.bathrooms ? Number(body.bathrooms) : null;
    const viewingFee = body.viewingFee ? Number(body.viewingFee) : undefined;
    const isAvailable = body.isAvailable !== false;

    if (!name || !description || !price || !location) {
      logger.warn({ userId, requestId, name, price, location }, 'Validation failed for rental creation');
      return NextResponse.json({ error: "Missing required fields: name, description, price, location" }, { status: 400 });
    }

    const uploadedUrls = Array.isArray(body.images) ? body.images.map(trustedImageUrl).filter(Boolean) : [];
    if (uploadedUrls.length !== (body.images?.length || 0) || uploadedUrls.length > MAX_FILES) {
      return NextResponse.json({ error: `Too many files (max ${MAX_FILES})` }, { status: 400 });
    }

    const rental = await createRental(userId, {
      name,
      description,
      price,
      location,
      bedrooms,
      bathrooms,
      viewingFee,
      images: uploadedUrls,
      isAvailable,
    });
    logger.info({ userId, rentalId: rental.id, requestId }, "Rental created");
    return NextResponse.json({ rental }, { status: 201 });
  } catch (error) {
    logger.error({ err: { message: error.message, stack: error.stack } }, 'Create rental error');
    if (error.message && error.message.includes('Active store manager')) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const requestId = crypto?.randomUUID?.() || Date.now().toString();
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    if (!validateCsrfToken(request)) {
      logger.warn({ route: '/api/store/rentals', requestId, userId }, 'CSRF token validation failed');
      return NextResponse.json({ error: 'CSRF token validation failed' }, { status: 403 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`store-rentals-patch:${userId}:${ip}`, 20, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429 });

    const body = await request.json();
    const { rentalId, isAvailable } = body || {};
    if (!rentalId || typeof isAvailable === "undefined") {
      logger.warn({ userId, requestId, rentalId }, 'Invalid PATCH payload');
      return NextResponse.json({ error: "rentalId and isAvailable are required" }, { status: 400 });
    }

    const store = await prisma.store.findFirst({ where: { userId } });
    if (!store) {
      logger.warn({ userId, requestId }, 'Store not found for user');
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }

    const ok = await updateRentalAvailability(rentalId, store.id, isAvailable);
    if (!ok) {
      logger.warn({ userId, requestId, rentalId }, 'Update failed - not found or not authorized');
      return NextResponse.json({ error: "Not found or not authorized" }, { status: 404 });
    }

    logger.info({ userId, requestId, rentalId, isAvailable }, 'Rental availability updated');
    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error({ err: { message: error.message, stack: error.stack } }, 'Update rental error');
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
