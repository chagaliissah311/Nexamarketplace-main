import prisma from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";
import { invalidateCacheTag } from '@/lib/cache';
import { createEventForProduct } from "@/services/entertainmentFlow";

const log = logger.child({ route: "/api/store/product" });
const PAGE_SIZE = 20;
const MAX_IMAGE_FILES = 6;
const MAX_VIDEO_FILES = 1;
const IMAGEKIT_HOSTS = new Set(["ik.imagekit.io"]);

function trustedMediaUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && IMAGEKIT_HOSTS.has(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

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

    if (!request.headers.get("content-type")?.includes("application/json")) {
      return NextResponse.json({ error: "Upload media directly, then submit JSON metadata" }, { status: 415 });
    }
    const body = await request.json();

    const name = body.name?.trim();
    const description = body.description?.trim();
    const mrp = Number(body.mrp || 0);
    const price = Number(body.price || 0);
    const category = body.category;
    const subCategory = body.subCategory;
    const type = body.type || "DIGITAL_DOWNLOAD";
    const rawAvailable = body.isAvailable;
    const isAvailable = rawAvailable == null ? true : String(rawAvailable).toLowerCase() !== "false";
    const isCustomService = body.isCustomService === true;
    const eventDate = body.eventDate;
    const eventVenue = body.eventVenue || null;
    const maxCapacity = body.maxCapacity ? Number.parseInt(body.maxCapacity, 10) : null;
    const downloadUrl = body.downloadUrl || null;
    const ticketTierName = body.ticketTierName?.toString() || null;
    const ticketTierPrice = body.ticketTierPrice ? Number(body.ticketTierPrice) : null;
    const ticketTierCapacity = body.ticketTierCapacity ? Number.parseInt(body.ticketTierCapacity, 10) : null;
    const allowWaitlist = body.allowWaitlist === true;
    const allowCancellation = body.allowCancellation === true;
    const cancellationPolicy = body.cancellationPolicy?.toString() || null;
    const refundPolicy = body.refundPolicy?.toString() || null;
    const reminderEnabled = body.reminderEnabled === true;
    const calendarIntegration = body.calendarIntegration === true;
    const uploadedImages = Array.isArray(body.images) ? body.images.map(trustedMediaUrl).filter(Boolean) : [];
    const uploadedVideos = Array.isArray(body.videoPreviews) ? body.videoPreviews.map(trustedMediaUrl).filter(Boolean) : [];

    if (!name || !description || !category || price <= 0) {
      return NextResponse.json({ error: "Missing or invalid required fields" }, { status: 400 });
    }

    if (!mainCategories.includes(category)) {
      return NextResponse.json({ error: "Invalid category" }, { status: 400 });
    }

    if (!entertainmentTypes.includes(type)) {
      return NextResponse.json({ error: "Invalid entertainment type" }, { status: 400 });
    }

    if (isCustomService && type !== "IN_PERSON_SESSION") {
      return NextResponse.json({ error: "Custom bookable services must be in-person sessions" }, { status: 400 });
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

    if (uploadedImages.length !== (body.images?.length || 0) || uploadedImages.length > MAX_IMAGE_FILES) {
      return NextResponse.json({ error: `Too many image files (max ${MAX_IMAGE_FILES})` }, { status: 400 });
    }

    if (uploadedVideos.length !== (body.videoPreviews?.length || 0) || uploadedVideos.length > MAX_VIDEO_FILES) {
      return NextResponse.json({ error: `Too many video files (max ${MAX_VIDEO_FILES})` }, { status: 400 });
    }

    // Persist the product before initializing optional event metadata so a
    // related event failure cannot roll back an otherwise valid listing.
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
        isCustomService,
        eventDate: eventDate ? new Date(eventDate) : null,
        maxCapacity,
        downloadUrl,
        storeId: store.id
      }
    });

    if (type === "IN_PERSON_SESSION" || type === "LIVE_STREAM_EVENT") {
      try {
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
      } catch (eventError) {
        // The product is already durable at this point. Do not report the
        // upload as failed (and invite duplicate submissions) when only its
        // optional event metadata could not be initialized.
        log.error(
          { productId: product.id, error: { message: eventError.message, stack: eventError.stack } },
          "Product created but event setup failed"
        );
      }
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
