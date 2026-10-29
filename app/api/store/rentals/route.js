import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createRental, findRentalsForStore, updateRentalAvailability } from "@/modules/rentals";
import imagekit from "@/configs/imageKit";
import logger from "@/lib/logger";
import { getCurrentAccessibleStore } from "@/modules/stores";

const log = logger.child({ route: "/api/store/rentals" });

export async function GET(request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`store-rentals:${userId}:${ip}`, 60, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429 });

    const store = await getCurrentAccessibleStore(userId, request);
    if (!store) {
      if (new URL(request.url).searchParams.has("storeId")) {
        return NextResponse.json({ error: "Store not found or access denied" }, { status: 403 });
      }
      return NextResponse.json({ rentals: [], pagination: { page: 1, limit: 25, hasMore: false } }, { status: 200 });
    }

    const searchParams = new URL(request.url).searchParams;
    const page = Math.max(Number(searchParams.get("page")) || 1, 1);
    const pageSize = Math.min(Math.max(Number(searchParams.get("limit")) || 25, 1), 100);
    const { rentals, pagination } = await findRentalsForStore(store.id, { page, limit: pageSize });
    log.info({ userId, storeId: store.id, count: rentals.length }, "Rentals fetched");
    return NextResponse.json({ rentals, pagination });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Store rentals error");
    return NextResponse.json({ error: "Failed to load rentals" }, { status: 500 });
  }
}

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB
const MAX_FILES = 5;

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
    const store = await getCurrentAccessibleStore(userId, request);
    if (!store) return NextResponse.json({ error: "Store not found or access denied" }, { status: 403 });

    // CSRF protection (defense-in-depth; proxy middleware also validates)
    if (!validateCsrfToken(request)) {
      logger.warn({ route: '/api/store/rentals', requestId, userId }, 'CSRF token validation failed');
      return NextResponse.json({ error: 'CSRF token validation failed' }, { status: 403 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`store-rentals-create:${userId}:${ip}`, 10, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429 });

    const formData = await request.formData();

    const name = String(formData.get("name") || "").trim();
    const description = String(formData.get("description") || "").trim();
    const location = String(formData.get("location") || "").trim();
    const price = parseFloat(formData.get("price") || 0);
    const bedrooms = formData.get("bedrooms") ? Number(formData.get("bedrooms")) : null;
    const bathrooms = formData.get("bathrooms") ? Number(formData.get("bathrooms")) : null;
    const totalUnits = formData.get("totalUnits") ? Number(formData.get("totalUnits")) : 1;
    const viewingFee = formData.get("viewingFee") ? parseFloat(formData.get("viewingFee")) : undefined;
    const isAvailable = formData.get("isAvailable") !== "false";

    if (!name || !description || !price || !location) {
      logger.warn({ userId, requestId, name, price, location }, 'Validation failed for rental creation');
      return NextResponse.json({ error: "Missing required fields: name, description, price, location" }, { status: 400 });
    }
    if (!Number.isSafeInteger(totalUnits) || totalUnits < 1 || totalUnits > 10000) {
      return NextResponse.json({ error: "Total units must be a whole number between 1 and 10000" }, { status: 400 });
    }

    const imageFiles = [];
    for (const [key, value] of formData.entries()) {
      if (key.startsWith("images") && value && typeof value === "object" && typeof value.arrayBuffer === "function") {
        imageFiles.push(value);
      }
    }

    if (imageFiles.length > MAX_FILES) {
      return NextResponse.json({ error: `Too many files (max ${MAX_FILES})` }, { status: 400 });
    }

    let uploadedUrls = [];
    const imageUrlsRaw = String(formData.get("imageUrls") || "").trim();
    if (imageUrlsRaw) {
      try {
        const parsed = JSON.parse(imageUrlsRaw);
        if (Array.isArray(parsed)) {
          uploadedUrls = parsed.filter((url) => typeof url === "string" && url.startsWith("https://"));
        }
      } catch (parseErr) {
        logger.warn({ userId, requestId, err: parseErr }, 'Failed to parse imageUrls');
      }
    }

    if (!uploadedUrls.length && imageFiles.length) {
      for (const image of imageFiles) {
        if (image.size > MAX_FILE_SIZE) {
          logger.warn({ userId, requestId, name: image.name, size: image.size }, 'Upload rejected - file too large');
          return NextResponse.json({ error: `File too large: ${image.name}` }, { status: 400 });
        }
        try {
          const buffer = Buffer.from(await image.arrayBuffer());
          const response = await imagekit.upload({
            file: buffer,
            fileName: image.name || `rental-${Date.now()}`,
            folder: "rentals/images",
          });
          if (response && response.url) uploadedUrls.push(response.url);
        } catch (uploadErr) {
          logger.error({ userId, requestId, err: uploadErr, file: image.name }, 'ImageKit upload failed');
          return NextResponse.json({ error: `Failed to upload image: ${image.name}` }, { status: 502 });
        }
      }
    }

    const rental = await createRental(store.id, {
      name,
      description,
      price,
      location,
      bedrooms,
      bathrooms,
      viewingFee,
      totalUnits,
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
    const store = await getCurrentAccessibleStore(userId, request);
    if (!store) return NextResponse.json({ error: "Store not found or access denied" }, { status: 403 });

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
