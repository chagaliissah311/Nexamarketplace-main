import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";

import {
  createRental,
  findRentalsForStore,
  findVendorStore,
  updateRentalAvailability,
} from "@/modules/rentals";

import { checkRateLimit } from "@/lib/redisRateLimiter";
import imagekit from "@/configs/imageKit";
import logger from "@/lib/logger";

const log = logger.child({
  route: "/api/store/rentals",
});

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB
const MAX_FILES = 5;

/* =========================================================
   CSRF VALIDATION
========================================================= */

function validateCsrfToken(request) {
  const headerToken = request.headers.get("x-csrf-token");
  const formToken = request.headers.get("x-csrf-token-form");
  const csrfToken = headerToken || formToken;

  const csrfSecret = process.env.CSRF_SECRET || "";

  // Validate against configured CSRF secret
  if (
    csrfToken &&
    csrfSecret &&
    csrfToken === csrfSecret
  ) {
    return true;
  }

  // Validate same-origin requests
  const origin = request.headers.get("origin") || "";
  const referer = request.headers.get("referer") || "";
  const requestOrigin = new URL(request.url).origin;

  if (origin === requestOrigin) {
    return true;
  }

  if (referer && referer.startsWith(requestOrigin)) {
    return true;
  }

  return false;
}

/* =========================================================
   GET - FETCH RENTALS
========================================================= */

export async function GET(request) {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const ip =
      request.headers.get("x-forwarded-for") || "global";

    const limit = await checkRateLimit(
      `store-rentals:${userId}:${ip}`,
      60,
      60000
    );

    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: "Too many requests",
          retryAfter: limit.resetAt,
        },
        { status: 429 }
      );
    }

    const store = await findVendorStore(userId);

    if (!store) {
      return NextResponse.json(
        { rentals: [] },
        { status: 200 }
      );
    }

    const rentals = await findRentalsForStore(store.id);

    log.info(
      {
        userId,
        storeId: store.id,
        count: rentals.length,
      },
      "Rentals fetched"
    );

    return NextResponse.json(
      { rentals },
      { status: 200 }
    );
  } catch (error) {
    log.error(
      {
        error: {
          message: error?.message,
          stack: error?.stack,
        },
      },
      "Store rentals error"
    );

    return NextResponse.json(
      { error: "Failed to load rentals" },
      { status: 500 }
    );
  }
}

/* =========================================================
   POST - CREATE RENTAL
========================================================= */

export async function POST(request) {
  const requestId =
    crypto.randomUUID();

  try {
    /* -------------------------
       Authentication
    ------------------------- */

    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    /* -------------------------
       CSRF
    ------------------------- */

    if (!validateCsrfToken(request)) {
      log.warn(
        {
          userId,
          requestId,
        },
        "CSRF token validation failed"
      );

      return NextResponse.json(
        {
          error: "CSRF token validation failed",
        },
        { status: 403 }
      );
    }

    /* -------------------------
       Rate limiting
    ------------------------- */

    const ip =
      request.headers.get("x-forwarded-for") || "global";

    const limit = await checkRateLimit(
      `store-rentals-create:${userId}:${ip}`,
      10,
      60000
    );

    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: "Too many requests",
          retryAfter: limit.resetAt,
        },
        { status: 429 }
      );
    }

    /* -------------------------
       Variables
    ------------------------- */

    let name = "";
    let description = "";
    let location = "";
    let price = 0;
    let bedrooms = null;
    let bathrooms = null;
    let viewingFee;
    let isAvailable = true;

    const uploadedUrls = [];
    const imageFiles = [];

    /* =====================================================
       READ REQUEST BODY
    ===================================================== */

    const contentType =
      request.headers.get("content-type") || "";

    /* -------------------------
       JSON REQUEST
    ------------------------- */

    if (contentType.includes("application/json")) {
      const body = await request.json();

      name = String(body.name || "").trim();

      description = String(
        body.description || ""
      ).trim();

      location = String(
        body.location || ""
      ).trim();

      price = Number(body.price);

      bedrooms =
        body.bedrooms !== undefined &&
        body.bedrooms !== null &&
        body.bedrooms !== ""
          ? Number(body.bedrooms)
          : null;

      bathrooms =
        body.bathrooms !== undefined &&
        body.bathrooms !== null &&
        body.bathrooms !== ""
          ? Number(body.bathrooms)
          : null;

      viewingFee =
        body.viewingFee !== undefined &&
        body.viewingFee !== null &&
        body.viewingFee !== ""
          ? Number(body.viewingFee)
          : undefined;

      isAvailable =
        body.isAvailable !== false;

      /*
       * If images are already ImageKit URLs,
       * keep them.
       */
      if (Array.isArray(body.images)) {
        for (const image of body.images) {
          if (
            typeof image === "string" &&
            image.trim()
          ) {
            uploadedUrls.push(
              image.trim()
            );
          }
        }
      }
    }

    /* -------------------------
       FORM DATA REQUEST
    ------------------------- */

    else if (
      contentType.includes("multipart/form-data")
    ) {
      const formData = await request.formData();

      name = String(
        formData.get("name") || ""
      ).trim();

      description = String(
        formData.get("description") || ""
      ).trim();

      location = String(
        formData.get("location") || ""
      ).trim();

      price = Number(
        formData.get("price") || 0
      );

      bedrooms =
        formData.get("bedrooms")
          ? Number(formData.get("bedrooms"))
          : null;

      bathrooms =
        formData.get("bathrooms")
          ? Number(formData.get("bathrooms"))
          : null;

      viewingFee =
        formData.get("viewingFee")
          ? Number(formData.get("viewingFee"))
          : undefined;

      isAvailable =
        formData.get("isAvailable") !== "false";

      /* -------------------------
         Collect uploaded images
      ------------------------- */

      for (const [key, value] of formData.entries()) {
        if (
          key.startsWith("images") &&
          value &&
          typeof value === "object" &&
          typeof value.arrayBuffer === "function"
        ) {
          imageFiles.push(value);
        }
      }
    }

    /* -------------------------
       Unsupported body
    ------------------------- */

    else {
      return NextResponse.json(
        {
          error: "Unsupported request content type",
        },
        { status: 415 }
      );
    }

    /* =====================================================
       VALIDATION
    ===================================================== */

    if (!name) {
      return NextResponse.json(
        { error: "Name is required" },
        { status: 400 }
      );
    }

    if (!description) {
      return NextResponse.json(
        { error: "Description is required" },
        { status: 400 }
      );
    }

    if (!location) {
      return NextResponse.json(
        { error: "Location is required" },
        { status: 400 }
      );
    }

    if (
      !Number.isFinite(price) ||
      price <= 0
    ) {
      return NextResponse.json(
        {
          error:
            "Price must be a valid number greater than 0",
        },
        { status: 400 }
      );
    }

    if (
      bedrooms !== null &&
      (!Number.isFinite(bedrooms) || bedrooms < 0)
    ) {
      return NextResponse.json(
        {
          error:
            "Bedrooms must be a valid number",
        },
        { status: 400 }
      );
    }

    if (
      bathrooms !== null &&
      (!Number.isFinite(bathrooms) || bathrooms < 0)
    ) {
      return NextResponse.json(
        {
          error:
            "Bathrooms must be a valid number",
        },
        { status: 400 }
      );
    }

    if (
      viewingFee !== undefined &&
      (!Number.isFinite(viewingFee) || viewingFee < 0)
    ) {
      return NextResponse.json(
        {
          error:
            "Viewing fee must be a valid number",
        },
        { status: 400 }
      );
    }

    /* =====================================================
       IMAGE VALIDATION
    ===================================================== */

    if (imageFiles.length > MAX_FILES) {
      return NextResponse.json(
        {
          error: `Too many files. Maximum is ${MAX_FILES}.`,
        },
        { status: 400 }
      );
    }

    /* =====================================================
       IMAGEKIT UPLOAD
    ===================================================== */

    for (const image of imageFiles) {
      if (image.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          {
            error: `File too large: ${image.name}`,
          },
          { status: 400 }
        );
      }

      try {
        const buffer = Buffer.from(
          await image.arrayBuffer()
        );

        const response = await imagekit.upload({
          file: buffer,
          fileName:
            image.name ||
            `rental-${Date.now()}`,
          folder: "rentals/images",
        });

        if (response?.url) {
          uploadedUrls.push(response.url);
        }
      } catch (uploadError) {
        log.error(
          {
            userId,
            requestId,
            file: image.name,
            error: {
              message: uploadError?.message,
              stack: uploadError?.stack,
            },
          },
          "ImageKit upload failed"
        );

        return NextResponse.json(
          {
            error: `Failed to upload image: ${image.name}`,
          },
          { status: 502 }
        );
      }
    }

    /* =====================================================
       CREATE RENTAL
    ===================================================== */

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

    log.info(
      {
        userId,
        rentalId: rental.id,
        requestId,
      },
      "Rental created successfully"
    );

    return NextResponse.json(
      { rental },
      { status: 201 }
    );
  } catch (error) {
    log.error(
      {
        requestId,
        error: {
          name: error?.name,
          message: error?.message,
          stack: error?.stack,
        },
      },
      "Create rental error"
    );

    /* -------------------------
       Known authorization error
    ------------------------- */

    if (
      error?.message?.includes(
        "Active store manager"
      )
    ) {
      return NextResponse.json(
        {
          error: error.message,
        },
        { status: 403 }
      );
    }

    /* -------------------------
       Development error details
    ------------------------- */

    if (
      process.env.NODE_ENV === "development"
    ) {
      return NextResponse.json(
        {
          error: "Internal Server Error",
          details: error?.message,
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        error: "Internal Server Error",
      },
      { status: 500 }
    );
  }
}

/* =========================================================
   PATCH - UPDATE RENTAL AVAILABILITY
========================================================= */

export async function PATCH(request) {
  const requestId =
    crypto.randomUUID();

  try {
    /* -------------------------
       Authentication
    ------------------------- */

    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    /* -------------------------
       CSRF
    ------------------------- */

    if (!validateCsrfToken(request)) {
      log.warn(
        {
          userId,
          requestId,
        },
        "CSRF token validation failed"
      );

      return NextResponse.json(
        {
          error: "CSRF token validation failed",
        },
        { status: 403 }
      );
    }

    /* -------------------------
       Rate limiting
    ------------------------- */

    const ip =
      request.headers.get("x-forwarded-for") || "global";

    const limit = await checkRateLimit(
      `store-rentals-patch:${userId}:${ip}`,
      20,
      60000
    );

    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: "Too many requests",
          retryAfter: limit.resetAt,
        },
        { status: 429 }
      );
    }

    /* -------------------------
       Request body
    ------------------------- */

    const body = await request.json();

    const {
      rentalId,
      isAvailable,
    } = body || {};

    if (
      !rentalId ||
      typeof isAvailable === "undefined"
    ) {
      return NextResponse.json(
        {
          error:
            "rentalId and isAvailable are required",
        },
        { status: 400 }
      );
    }

    /* -------------------------
       Find store
    ------------------------- */

    const store =
      await findVendorStore(userId);

    if (!store) {
      log.warn(
        {
          userId,
          requestId,
        },
        "Store not found"
      );

      return NextResponse.json(
        {
          error: "Store not found",
        },
        { status: 404 }
      );
    }

    /* -------------------------
       Update rental
    ------------------------- */

    const updated =
      await updateRentalAvailability(
        rentalId,
        store.id,
        isAvailable
      );

    if (!updated) {
      log.warn(
        {
          userId,
          requestId,
          rentalId,
        },
        "Rental not found or unauthorized"
      );

      return NextResponse.json(
        {
          error:
            "Not found or not authorized",
        },
        { status: 404 }
      );
    }

    log.info(
      {
        userId,
        requestId,
        rentalId,
        isAvailable,
      },
      "Rental availability updated"
    );

    return NextResponse.json(
      { success: true },
      { status: 200 }
    );
  } catch (error) {
    log.error(
      {
        requestId,
        error: {
          name: error?.name,
          message: error?.message,
          stack: error?.stack,
        },
      },
      "Update rental error"
    );

    return NextResponse.json(
      {
        error: "Internal Server Error",
      },
      { status: 500 }
    );
  }
}
