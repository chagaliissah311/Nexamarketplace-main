import prisma from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import imagekit from "@/configs/imageKit";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";
import { invalidateCacheTag } from '@/lib/cache';
import { validateUploadFile } from "@/lib/mediaUploadValidation";
import { createEventForProduct } from "@/services/entertainmentFlow";

const log = logger.child({ route: "/api/store/product" });
const PAGE_SIZE = 20;
const MAX_IMAGE_FILES = 6;
const MAX_VIDEO_FILES = 1;
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const MAX_VIDEO_SIZE = 25 * 1024 * 1024;

export const dynamic = "force-dynamic";

const mainCategories = [
  "DRAMA_AND_THEATER",
  "MUSIC",
  "DANCE",
  "FILM_AND_MEDIA",
  "LIVE_ENTERTAINMENT",
  "COACHING_AND_MASTERCLASSES",
  "KENYAN_RENTAL_HOUSES",
  "FASHION_AND_BEAUTY",
  "ART_AND_CULTURE",
  "COMEDY",
];

const entertainmentTypes = [
  "DIGITAL_DOWNLOAD",
  "LIVE_STREAM_EVENT",
  "IN_PERSON_SESSION",
  "SUBSCRIPTION",
];

export async function POST(request) {
  try {
    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`store-product:${ip}`, 15, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } });
    }

    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await request.formData();

    const name = formData.get("name");
    const description = formData.get("description");
    const mrp = parseFloat(formData.get("mrp") || "0");
    const price = parseFloat(formData.get("price") || "0");
    const category = formData.get("category");
    const subCategory = formData.get("subCategory");
    const type = formData.get("type") || "DIGITAL_DOWNLOAD";
    const rawAvailable = formData.get("isAvailable");
    const isAvailable = rawAvailable == null ? true : String(rawAvailable).toLowerCase() !== "false";
    const eventDate = formData.get("eventDate");
    const eventVenue = formData.get("eventVenue") || null;
    const maxCapacity = formData.get("maxCapacity") ? parseInt(formData.get("maxCapacity")) : null;
    const downloadUrl = formData.get("downloadUrl") || null;
    const ticketTierName = formData.get("ticketTierName")?.toString() || null;
    const ticketTierPrice = formData.get("ticketTierPrice") ? parseFloat(formData.get("ticketTierPrice")) : null;
    const ticketTierCapacity = formData.get("ticketTierCapacity") ? parseInt(formData.get("ticketTierCapacity")) : null;
    const allowWaitlist = formData.get("allowWaitlist") === "true";
    const allowCancellation = formData.get("allowCancellation") === "true";
    const cancellationPolicy = formData.get("cancellationPolicy")?.toString() || null;
    const refundPolicy = formData.get("refundPolicy")?.toString() || null;
    const reminderEnabled = formData.get("reminderEnabled") === "true";
    const calendarIntegration = formData.get("calendarIntegration") === "true";

    const imageFiles = [];
    const videoPreviewFiles = [];
    
    for (const [key, value] of formData.entries()) {
        if (key.startsWith("images_") && value && typeof value === "object" && "arrayBuffer" in value) {
            imageFiles.push(value);
        }
        if (key.startsWith("videoPreviews_") && value && typeof value === "object" && "arrayBuffer" in value) {
            videoPreviewFiles.push(value);
        }
    }

    if (!name || !description || !category || price <= 0) {
      return NextResponse.json({ error: "Missing or invalid required fields" }, { status: 400 });
    }

    if (!mainCategories.includes(category)) {
      return NextResponse.json({ error: "Invalid category" }, { status: 400 });
    }

    if (!entertainmentTypes.includes(type)) {
      return NextResponse.json({ error: "Invalid entertainment type" }, { status: 400 });
    }

    const store = await prisma.store.findFirst({
        where: { userId: userId, status: "approved" }
    });

    if (!store) {
      return NextResponse.json({ error: "Store not found or not approved" }, { status: 403 });
    }

    if (store.storeType === "RENTALS" && category !== "KENYAN_RENTAL_HOUSES") {
      return NextResponse.json({ error: "Rental stores can only publish rental properties" }, { status: 400 });
    }
    if (store.storeType !== "RENTALS" && category === "KENYAN_RENTAL_HOUSES") {
      return NextResponse.json({ error: "General stores cannot publish rental properties" }, { status: 400 });
    }

    if (imageFiles.length > MAX_IMAGE_FILES) {
      return NextResponse.json({ error: `Too many image files (max ${MAX_IMAGE_FILES})` }, { status: 400 });
    }

    if (videoPreviewFiles.length > MAX_VIDEO_FILES) {
      return NextResponse.json({ error: `Too many video files (max ${MAX_VIDEO_FILES})` }, { status: 400 });
    }

    const uploadedImages = [];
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

    const uploadedVideos = [];
    for (const video of videoPreviewFiles) {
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

    const product = await prisma.product.create({
        data: {
            name,
            description,
            mrp: mrp || price,
            price,
            images: uploadedImages.length > 0 ? uploadedImages : [],
            videoPreviewUrl: uploadedVideos[0] || null,
            videoPreviews: uploadedVideos,
            category,
            subCategory: subCategory || "",
            type,
            isAvailable,
            eventDate: eventDate ? new Date(eventDate) : null,
            maxCapacity,
            downloadUrl,
            storeId: store.id
        }
    });

    if (type === "IN_PERSON_SESSION" || type === "LIVE_STREAM_EVENT") {
      await createEventForProduct(product, {
        title: name,
        description,
        venue: eventVenue,
        ticketTierName,
        ticketTierPrice,
        ticketTierCapacity,
        allowWaitlist,
        allowCancellation,
        cancellationPolicy,
        refundPolicy,
        reminderEnabled,
        calendarIntegration,
        startsAt: eventDate || new Date(),
      });
    }

    log.info({ userId, storeId: store.id, productId: product.id }, "Product created");
    // Invalidate product listing caches so new product appears promptly
    try {
      await invalidateCacheTag('cache:products:keys');
      await invalidateCacheTag(`cache:store-products:${store.id}:keys`);
    } catch (e) {
      log.warn({ err: e.message }, 'Failed to invalidate product caches');
    }
    return NextResponse.json({ message: "Product created successfully", product }, { status: 201 });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Product creation error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
