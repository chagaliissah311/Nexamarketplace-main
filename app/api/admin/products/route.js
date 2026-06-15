import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import imagekit from "@/configs/imageKit";
import { checkRateLimit } from "@/lib/ratelimit";

function sanitize(value) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001F\u007F]/g, "").trim();
}

const mainCategories = [
  "DRAMA_AND_THEATER", "MUSIC", "DANCE", "KENYAN_RENTAL_HOUSES", "COMEDY",
  "ART_AND_CULTURE", "FASHION_AND_BEAUTY", "FILM_AND_MEDIA",
  "LIVE_ENTERTAINMENT", "COACHING_AND_MASTERCLASSES"
];

const entertainmentTypes = [
  "DIGITAL_DOWNLOAD", "LIVE_STREAM_EVENT",
  "IN_PERSON_SESSION", "SUBSCRIPTION"
];

// Re-engineered access verification layer to cleanly support VENDORS
async function verifyAccess() {
  const { userId } = await auth();
  if (!userId) return { allowed: false, role: null, userId: null };

  let clerkEmail = "";
  try {
    const clerkUser = await currentUser();
    clerkEmail = clerkUser?.emailAddresses?.[0]?.emailAddress?.toLowerCase() || "";
  } catch {
    // silently ignore Clerk API connection drops
  }

  // Absolute fallback escape hatch check for Master Site Administrators
  const adminEmail = (process.env.ADMIN_EMAIL || "").toLowerCase();
  if (adminEmail && clerkEmail === adminEmail) {
    return { allowed: true, role: "ADMIN", userId };
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });

  // FIXED: Expanded access validation boundary list to allow core actions for vendors
  const allowedRoles = ["ADMIN", "VENDOR"];
  const isAllowed = user?.role && allowedRoles.includes(user.role);

  return {
    allowed: !!isAllowed,
    role: user?.role || "USER",
    userId,
  };
}

// 1. GET HANDLER
export async function GET(request) {
  try {
    const { allowed, role, userId } = await verifyAccess();
    if (!allowed) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");
    const filterStoreId = searchParams.get("storeId");

    let products = [];

    // Filter scope based strictly on execution security token metrics
    if (role === "VENDOR") {
      const vendorStore = await prisma.store.findFirst({
        where: { userId: userId },
      });

      if (!vendorStore) {
        return NextResponse.json({ products: [] }, { status: 200 });
      }

      products = await prisma.product.findMany({
        where: {
          storeId: vendorStore.id,
          ...(type ? { type } : {}),
          ...(searchParams.get("category") ? { category: searchParams.get("category") } : {}),
        },
        include: { rating: true, store: true },
      });
    } else {
      // Admins are granted unfiltered read sweeps
      products = await prisma.product.findMany({
        where: {
          ...(filterStoreId ? { storeId: filterStoreId } : {}),
          ...(type ? { type } : {}),
          ...(searchParams.get("category") ? { category: searchParams.get("category") } : {}),
        },
        include: { rating: true, store: true },
      });
    }

    return NextResponse.json({ products }, { status: 200 });
  } catch (error) {
    console.error("🚨 Products GET Fetch Error:", error);
    return NextResponse.json({ error: error?.message || "Internal Server Error" }, { status: 500 });
  }
}

// 2. POST HANDLER
export async function POST(request) {
  try {
    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = checkRateLimit(`admin-products:${ip}`, 20, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const { allowed, role, userId } = await verifyAccess();
    if (!allowed) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let formData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json({ error: "Malformed or missing form data body" }, { status: 400 });
    }

    const name = sanitize(formData.get("name"));
    const description = sanitize(formData.get("description"));
    const category = sanitize(formData.get("category"));
    const subCategory = sanitize(formData.get("subCategory"));
    const type = sanitize(formData.get("type")) || "DIGITAL_DOWNLOAD";

    const mrp = parseFloat(formData.get("mrp") || "0");
    const price = parseFloat(formData.get("price") || "0");
    const isAvailable = formData.get("isAvailable") === "true";
    const eventDate = formData.get("eventDate");
    const maxCapacity = formData.get("maxCapacity") ? parseInt(formData.get("maxCapacity")) : null;
    const downloadUrl = sanitize(formData.get("downloadUrl") || "");

    let storeId = sanitize(formData.get("storeId"));

    if (!name || !description || !category || price <= 0) {
      return NextResponse.json({ error: "Missing or invalid required fields" }, { status: 400 });
    }

    if (role === "VENDOR") {
      const vendorStore = await prisma.store.findFirst({
        where: { userId: userId },
      });
      if (!vendorStore) {
        return NextResponse.json({ error: "Vendor store configuration profile not found." }, { status: 404 });
      }
      storeId = vendorStore.id; // Enforce ownership protection mapping boundaries
    }

    if (!storeId) {
      return NextResponse.json({ error: "Target Store assignment destination is required" }, { status: 400 });
    }

    if (!mainCategories.includes(category)) {
      return NextResponse.json({ error: "Invalid category" }, { status: 400 });
    }

    if (!entertainmentTypes.includes(type)) {
      return NextResponse.json({ error: "Invalid entertainment type" }, { status: 400 });
    }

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

    const uploadedImages = [];
    for (const image of imageFiles) {
      const buffer = Buffer.from(await image.arrayBuffer());
      const response = await imagekit.upload({
        file: buffer,
        fileName: image.name,
        folder: "products/images",
      });
      const optimizedUrl = imagekit.url({
        path: response.filePath,
        transformation: [{ quality: "auto" }, { format: "webp" }, { width: "800" }],
      });
      uploadedImages.push(optimizedUrl);
    }

    const uploadedVideos = [];
    for (const video of videoPreviewFiles) {
      const buffer = Buffer.from(await video.arrayBuffer());
      const response = await imagekit.upload({
        file: buffer,
        fileName: video.name,
        folder: "products/videos",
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
        storeId: String(storeId),
      },
    });

    return NextResponse.json({ message: "Product created successfully", product }, { status: 201 });
  } catch (error) {
    console.error("🚨 Product creation failure:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

// 3. PATCH HANDLER
export async function PATCH(request) {
  try {
    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = checkRateLimit(`admin-products:${ip}`, 30, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const { allowed, role, userId } = await verifyAccess();
    if (!allowed) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const contentType = request.headers.get("content-type") || "";
    let images = [];
    let productIdRaw;

    // A. Handling Dynamic Multi-Part Content Types
    if (contentType.includes("multipart/form-data")) {
      let formData;
      try {
        formData = await request.formData();
      } catch {
        return NextResponse.json({ error: "Malformed multipart form data" }, { status: 400 });
      }

      productIdRaw = formData.get("productId");
      if (!productIdRaw) {
        return NextResponse.json({ error: "Product ID required" }, { status: 400 });
      }

      // STRICT PROTECTION DETECTOR: Vendors can't cross-modify elements belonging to others
      if (role === "VENDOR") {
        const vendorStore = await prisma.store.findFirst({ where: { userId } });
        const existingTarget = await prisma.product.findUnique({ where: { id: String(productIdRaw) } });
        if (!vendorStore || !existingTarget || existingTarget.storeId !== vendorStore.id) {
          return NextResponse.json({ error: "Forbidden modification target assignment" }, { status: 403 });
        }
      }

      const name = sanitize(formData.get("name"));
      const description = sanitize(formData.get("description"));
      const price = parseFloat(formData.get("price") || "0");
      const mrp = parseFloat(formData.get("mrp") || "0");
      const isAvailable = formData.get("isAvailable") === "true";
      const category = sanitize(formData.get("category"));
      const imageBase64 = formData.get("imageBase64");

      if (imageBase64 && typeof imageBase64 === "string" && imageBase64.startsWith("data:")) {
        const base64Data = imageBase64.split(",")[1];
        const buffer = Buffer.from(base64Data, "base64");
        const ext = imageBase64.split(";")[0].split("/")[1] || "jpg";
        try {
          const response = await imagekit.upload({
            file: buffer,
            fileName: `product-${productIdRaw}-${Date.now()}.${ext}`,
            folder: "products/images",
          });
          const optimizedUrl = imagekit.url({
            path: response.filePath,
            transformation: [{ quality: "auto" }, { format: "webp" }, { width: "800" }],
          });
          images.push(optimizedUrl);
        } catch (uploadError) {
          console.error("⚠️ Silent ImageKit Base64 Upload Failure:", uploadError);
        }
      }

      for (const [key, value] of formData.entries()) {
        if (key.startsWith("image_") && value && typeof value === "object" && "arrayBuffer" in value) {
          try {
            const buffer = Buffer.from(await value.arrayBuffer());
            const response = await imagekit.upload({
              file: buffer,
              fileName: value.name,
              folder: "products/images",
            });
            images.push(
              imagekit.url({
                path: response.filePath,
                transformation: [{ quality: "auto" }, { format: "webp" }, { width: "800" }],
              })
            );
          } catch (uploadError) {
            console.error("⚠️ Silent ImageKit File Upload Failure:", uploadError);
          }
        }
      }

      const cleanUpdateData = {};
      if (name) cleanUpdateData.name = name;
      if (description) cleanUpdateData.description = description;
      if (price > 0) cleanUpdateData.price = price;
      if (mrp > 0) cleanUpdateData.mrp = mrp;
      if (formData.get("isAvailable") !== null) cleanUpdateData.isAvailable = isAvailable;
      if (images.length > 0) cleanUpdateData.images = images;
      if (category) {
        cleanUpdateData.category = category.toUpperCase().replace(/[\s&]+/g, "_");
      }

      const updated = await prisma.product.update({
        where: { id: String(productIdRaw) },
        data: cleanUpdateData,
      });

      return NextResponse.json({ message: "Product updated", product: updated }, { status: 200 });

    // B. Handling JSON Body Toggle Formats
    } else {
      let body;
      try {
        body = await request.json();
      } catch {
        return NextResponse.json({ error: "Malformed JSON body" }, { status: 400 });
      }

      const targetId = body?.productId;
      const isAvailableToggle = body?.isAvailable;

      if (!targetId) {
        return NextResponse.json({ error: "Product ID is required" }, { status: 400 });
      }

      if (role === "VENDOR") {
        const vendorStore = await prisma.store.findFirst({ where: { userId } });
        const existingTarget = await prisma.product.findUnique({ where: { id: String(targetId) } });
        if (!vendorStore || !existingTarget || existingTarget.storeId !== vendorStore.id) {
          return NextResponse.json({ error: "Forbidden modification target assignment" }, { status: 403 });
        }
      }

      const updated = await prisma.product.update({
        where: { id: String(targetId) },
        data: { isAvailable: !!isAvailableToggle },
      });

      return NextResponse.json({ message: "Product availability updated", product: updated }, { status: 200 });
    }
  } catch (error) {
    console.error("🚨 CRITICAL PRODUCT PATCH CRASH ERROR:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

// 4. DELETE HANDLER
export async function DELETE(request) {
  try {
    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = checkRateLimit(`admin-products:${ip}`, 20, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const { allowed, role, userId } = await verifyAccess();
    if (!allowed) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let productId;
    try {
      const body = await request.json();
      productId = body?.productId;
    } catch {
      return NextResponse.json({ error: "Invalid JSON input" }, { status: 400 });
    }

    if (!productId) {
      return NextResponse.json({ error: "Product ID required" }, { status: 400 });
    }

    if (role === "VENDOR") {
      const vendorStore = await prisma.store.findFirst({ where: { userId } });
      const targetProduct = await prisma.product.findUnique({ where: { id: String(productId) } });
      if (!vendorStore || !targetProduct || targetProduct.storeId !== vendorStore.id) {
        return NextResponse.json({ error: "Unauthorized product destruction request" }, { status: 403 });
      }
    }

    await prisma.product.delete({
      where: { id: String(productId) },
    });

    return NextResponse.json({ message: "Product deleted successfully" }, { status: 200 });
  } catch (error) {
    console.error("🚨 Product deletion error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}