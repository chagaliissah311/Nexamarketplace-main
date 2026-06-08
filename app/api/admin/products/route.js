import { NextResponse } from "next/server";
import { getAuth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import imagekit from "@/configs/imageKit";

function sanitize(value) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001F\u007F]/g, "").trim();
}

const mainCategories = [
  "DRAMA_AND_THEATER", "MUSIC", "DANCE",
  "FILM_AND_MEDIA", "LIVE_ENTERTAINMENT", "COACHING_AND_MASTERCLASSES"
];

const entertainmentTypes = [
  "DIGITAL_DOWNLOAD", "LIVE_STREAM_EVENT",
  "IN_PERSON_SESSION", "SUBSCRIPTION"
];

async function verifyAdmin(request) {
  const { userId } = getAuth(request);
  if (!userId) return false;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });

  const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase();
  return !!user?.email && user.email.toLowerCase() === adminEmail;
}

export async function GET(request) {
  try {
    const isAdmin = await verifyAdmin(request);
    if (!isAdmin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");

    const queryOptions = {};
    if (type) {
      queryOptions.where = { type: type };
    }

    const products = await prisma.product.findMany(queryOptions);
    return NextResponse.json({ products }, { status: 200 });

  } catch (error) {
    console.error("Auth / admin products GET error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const isAdmin = await verifyAdmin(request);
    if (!isAdmin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await request.formData();

    const name        = sanitize(formData.get("name"));
    const description = sanitize(formData.get("description"));
    const category    = sanitize(formData.get("category"));
    const subCategory = sanitize(formData.get("subCategory"));
    const type        = sanitize(formData.get("type")) || "DIGITAL_DOWNLOAD";

    const mrp         = parseFloat(formData.get("mrp") || "0");
    const price       = parseFloat(formData.get("price") || "0");
    const isAvailable = formData.get("isAvailable") === "true";
    const eventDate   = formData.get("eventDate");
    const maxCapacity = formData.get("maxCapacity") ? parseInt(formData.get("maxCapacity")) : null;
    const downloadUrl = sanitize(formData.get("downloadUrl") || "");
    const storeId     = sanitize(formData.get("storeId"));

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

    if (!name || !description || !category || price <= 0 || !storeId) {
      return NextResponse.json({ error: "Missing or invalid required fields" }, { status: 400 });
    }

    if (!mainCategories.includes(category)) {
      return NextResponse.json({ error: "Invalid category" }, { status: 400 });
    }

    if (!entertainmentTypes.includes(type)) {
      return NextResponse.json({ error: "Invalid entertainment type" }, { status: 400 });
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
    console.error("Admin product creation error:", error);
    return NextResponse.json({ error: "Internal Server Error", details: error.message }, { status: 500 });
  }
}

// ✅ Add PATCH handler for toggleAvailability
export async function PATCH(request) {
  try {
    const isAdmin = await verifyAdmin(request);
    if (!isAdmin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { productId, isAvailable } = await request.json();

    if (!productId) {
      return NextResponse.json({ error: "Product ID required" }, { status: 400 });
    }

    const updated = await prisma.product.update({
      where: { id: productId },
      data: { isAvailable },
    });

    return NextResponse.json({ message: "Product availability updated", product: updated }, { status: 200 });
  } catch (error) {
    console.error("Admin product PATCH error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

// ✅ Add DELETE handler for deleteProduct
export async function DELETE(request) {
  try {
    const isAdmin = await verifyAdmin(request);
    if (!isAdmin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { productId } = await request.json();

    if (!productId) {
      return NextResponse.json({ error: "Product ID required" }, { status: 400 });
    }

    await prisma.product.delete({
      where: { id: productId },
    });

    return NextResponse.json({ message: "Product deleted successfully" }, { status: 200 });
  } catch (error) {
    console.error("Admin product DELETE error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

