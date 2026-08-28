import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { requireAdmin } from "@/lib/adminAuth";
import { findProducts } from "@/modules/catalog/index.js";
import { invalidateCacheTag } from "@/lib/cache";
import logger from "@/lib/logger";
import imagekit from "@/configs/imageKit";
import { validateUploadFile } from "@/lib/mediaUploadValidation";
import { createEventForProduct } from "@/modules/entertainment/index.js";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/admin/products" });
const PAGE_SIZE = 50;
const MAX_IMAGE_FILES = 8;
const MAX_VIDEO_FILES = 2;
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const MAX_VIDEO_SIZE = 25 * 1024 * 1024;

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`admin-products:${ip}`, 30, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } });
    }

    const contentType = request.headers.get("content-type") || "";
    let formDataBody;
    let formValues = {};
    if (contentType.includes("multipart/form-data")) {
      formDataBody = await request.formData();
      for (const [key, value] of formDataBody.entries()) {
        if (!(value instanceof File)) {
          formValues[key] = value;
        }
      }
    } else {
      formValues = await request.json();
    }

    const {
      name,
      description,
      price,
      category,
      storeId,
      mrp,
      maxCapacity,
      downloadUrl,
      type,
      subCategory,
      eventDate,
      eventVenue,
      ticketTierName,
      ticketTierPrice,
      ticketTierCapacity,
      allowWaitlist,
      allowCancellation,
      cancellationPolicy,
      refundPolicy,
      reminderEnabled,
      calendarIntegration,
    } = formValues;

    if (!name || price === undefined) {
      return NextResponse.json({ error: "Name and price are required" }, { status: 400 });
    }

    const numericPrice = Number(price);
    if (Number.isNaN(numericPrice) || numericPrice < 0) {
      return NextResponse.json({ error: "Invalid price" }, { status: 400 });
    }
    const rawAvailable = formValues.isAvailable;
    const isAvailable = rawAvailable == null ? true : String(rawAvailable).toLowerCase() !== "false";

    let uploadedImages = [];
    let uploadedVideos = [];
    if (formDataBody instanceof FormData) {
      const allEntries = Array.from(formDataBody.entries());
      const imageFiles = [];
      const videoFiles = [];
      for (const [key, value] of allEntries) {
        if (key.startsWith("images_") && value instanceof File) {
          imageFiles.push(value);
        } else if (key.startsWith("videoPreviews_") && value instanceof File) {
          videoFiles.push(value);
        }
      }

      if (imageFiles.length > MAX_IMAGE_FILES) {
        return NextResponse.json({ error: `Too many image files (max ${MAX_IMAGE_FILES})` }, { status: 400 });
      }

      if (videoFiles.length > MAX_VIDEO_FILES) {
        return NextResponse.json({ error: `Too many video files (max ${MAX_VIDEO_FILES})` }, { status: 400 });
      }

      for (const image of imageFiles) {
        const validation = validateUploadFile(image, { allowedTypes: ["image/jpeg", "image/png", "image/webp", "image/gif"], maxSizeBytes: MAX_IMAGE_SIZE, fieldName: image.name || "image" });
        if (!validation.ok) {
          return NextResponse.json({ error: validation.error }, { status: 400 });
        }
        const buffer = Buffer.from(await image.arrayBuffer());
        const response = await imagekit.upload({
          file: buffer,
          fileName: image.name,
          folder: "products/images"
        });
        const optimizedUrl = imagekit.url({
          path: response.filePath,
          transformation: [
            { quality: "auto" },
            { format: "webp" },
            { width: "800" }
          ]
        });
        uploadedImages.push(optimizedUrl);
      }

      for (const video of videoFiles) {
        const validation = validateUploadFile(video, { allowedTypes: ["video/mp4", "video/quicktime", "video/webm"], maxSizeBytes: MAX_VIDEO_SIZE, fieldName: video.name || "video" });
        if (!validation.ok) {
          return NextResponse.json({ error: validation.error }, { status: 400 });
        }
        const buffer = Buffer.from(await video.arrayBuffer());
        const response = await imagekit.upload({
          file: buffer,
          fileName: video.name,
          folder: "products/videos"
        });
        uploadedVideos.push(response.filePath);
      }
    }

    const product = await prisma.product.create({
      data: {
        name,
        description,
        mrp: mrp !== undefined ? Number(mrp) : numericPrice,
        price: numericPrice,
        subCategory: subCategory || "",
        category,
        type: type || "DIGITAL_DOWNLOAD",
        isAvailable,
        images: uploadedImages,
        videoPreviews: uploadedVideos,
        storeId: storeId || null,
        eventDate: eventDate || null,
        maxCapacity: maxCapacity !== undefined ? Number(maxCapacity) : null,
        downloadUrl: downloadUrl || null,
      },
    });

    if ((type || "DIGITAL_DOWNLOAD") === "IN_PERSON_SESSION" || (type || "DIGITAL_DOWNLOAD") === "LIVE_STREAM_EVENT") {
      await createEventForProduct(product, {
        title: name,
        description,
        venue: eventVenue || null,
        ticketTierName: ticketTierName || null,
        ticketTierPrice: ticketTierPrice !== undefined ? Number(ticketTierPrice) : null,
        ticketTierCapacity: ticketTierCapacity !== undefined ? Number(ticketTierCapacity) : null,
        allowWaitlist: String(allowWaitlist).toLowerCase() === "true",
        allowCancellation: String(allowCancellation).toLowerCase() === "true",
        cancellationPolicy: cancellationPolicy || null,
        refundPolicy: refundPolicy || null,
        reminderEnabled: String(reminderEnabled).toLowerCase() === "true",
        calendarIntegration: String(calendarIntegration).toLowerCase() === "true",
        startsAt: eventDate || new Date(),
      });
    }

    try {
      await invalidateCacheTag("cache:products:keys");
      if (product.storeId) {
        await invalidateCacheTag(`cache:store-products:${product.storeId}:keys`);
      }
    } catch (cacheError) {
      log.warn({ error: cacheError?.message }, "Failed to invalidate caches after product create");
    }

    log.info({ productId: product.id, storeId: product.storeId }, "Product created");
    return NextResponse.json({ product }, { status: 201 });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Products POST error");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}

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
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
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
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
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
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}
