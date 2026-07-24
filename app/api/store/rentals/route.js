import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { findRentalsForStore, createRental, updateRentalAvailability } from "@/services/rental.service";
import { notifyRentalBookingDecided } from "@/services/notification.service";
import { inngest } from "@/inngest/client";
import imagekit from "@/configs/imageKit";
import prisma from "@/lib/prisma";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/store/rentals" });

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`store-rentals:${userId}:${ip}`, 60, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429 });

    const store = await prisma.store.findFirst({ where: { userId } });
    if (!store) return NextResponse.json({ rentals: [], bookings: [] }, { status: 200 });

    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");

    // 📋 Sub-endpoint: Get pending rental viewing bookings for the vendor's store
    if (type === "bookings") {
      const bookings = await prisma.order.findMany({
        where: {
          storeId: store.id,
          status: "BOOKING_REQUESTED",
          orderItems: {
            some: {
              product: { type: "RENTAL" }
            }
          }
        },
        include: {
          orderItems: { include: { product: true } },
          user: { select: { id: true, name: true, email: true } } // Fetching buyer info
        },
        orderBy: { createdAt: "desc" }
      });

      log.info({ userId, storeId: store.id, count: bookings.length }, "Pending rental bookings fetched");
      return NextResponse.json({ bookings });
    }

    // Default behavior: Fetch catalog items
    const rentals = await findRentalsForStore(store.id);
    log.info({ userId, storeId: store.id, count: rentals.length }, "Rentals fetched");
    return NextResponse.json({ rentals });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Store rentals GET error");
    return NextResponse.json({ error: "Failed to load store data" }, { status: 500 });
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
    const viewingFee = formData.get("viewingFee") ? parseFloat(formData.get("viewingFee")) : undefined;
    const isAvailable = formData.get("isAvailable") !== "false";

    if (!name || !description || !price || !location) {
      logger.warn({ userId, requestId, name, price, location }, 'Validation failed for rental creation');
      return NextResponse.json({ error: "Missing required fields: name, description, price, location" }, { status: 400 });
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

    const uploadedUrls = [];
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
    const { rentalId, isAvailable, orderId, action, phone } = body || {};

    const store = await prisma.store.findFirst({ where: { userId } });
    if (!store) {
      logger.warn({ userId, requestId }, 'Store not found for user');
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }

    // 🤝 Workflow Handling: Approve / Reject Pending Bookings
    if (orderId && action) {
      if (!["APPROVE", "REJECT"].includes(action)) {
        return NextResponse.json({ error: "Invalid action. Use APPROVE or REJECT" }, { status: 400 });
      }

      // Verify the order actually belongs to this store manager's store
      const order = await prisma.order.findFirst({
        where: { id: orderId, storeId: store.id, status: "BOOKING_REQUESTED" },
        include: { orderItems: { include: { product: true } } }
      });

      if (!order) {
        return NextResponse.json({ error: "Pending order not found or unauthorized" }, { status: 404 });
      }

  if (action === "REJECT") {
  await prisma.bookingSlot.updateMany({
    where: { productId: order.orderItems[0]?.productId || "", buyerId: order.userId, status: "PENDING" },
    data: { status: "CANCELLED" },
  });

  await prisma.order.update({ where: { id: orderId }, data: { status: "CANCELLED" } });
  await notifyRentalBookingDecided(orderId, order.userId, order.storeId, userId, false);
  logger.info({ userId, orderId, requestId }, "Booking request rejected by vendor");
  return NextResponse.json({ success: true, message: "Booking rejected and order cancelled." });
  }

  if (action === "APPROVE") {
  const totalFee = order.total;

  const stkUrl = new URL("/api/stkpush", request.url);
  const stkRes = await fetch(stkUrl.toString(), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-service-secret": process.env.INTERNAL_SERVICE_SECRET || "",
      "x-user-id": order.userId,
    },
    body: JSON.stringify({ amount: totalFee, phone, orderId: order.id }),
  });

  const stkData = await stkRes.json();

  if (!stkRes.ok || !stkData.success) {
    logger.warn({ userId, orderId, stkError: stkData.error }, "STK push configuration failed upon manual approval");
    return NextResponse.json({ error: stkData.error || "Failed to trigger M-Pesa STK push payload" }, { status: 400 });
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 15 * 60 * 1000);

  await prisma.order.update({
    where: { id: orderId },
    data: {
      checkoutRequestId: stkData.data?.CheckoutRequestID || undefined,
      paymentInitiatedAt: now,
      paymentExpiresAt: expiresAt,
    },
  });

  await prisma.bookingSlot.updateMany({
    where: { productId: order.orderItems[0]?.productId || "", buyerId: order.userId, status: "PENDING" },
    data: { status: "CONFIRMED" },
  });

  await notifyRentalBookingDecided(orderId, order.userId, order.storeId, userId, true);
  logger.info({ userId, orderId, requestId }, "Booking approved and STK push transmitted successfully");
  return NextResponse.json({ success: true, message: "Booking approved and STK Push initiated.", stk: stkData });
  }
    }

    // Default behavior: Toggle rental availability boolean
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
