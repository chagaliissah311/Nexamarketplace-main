import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server"; 
import imagekit from "@/configs/imageKit";
import { checkRateLimit } from "@/lib/ratelimit";

// Clean up input strings to protect against basic hidden character injections
function sanitize(value) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001F\u007F]/g, "").trim();
}

// Fetch the vendor's store based on their verified Clerk ID
async function getStoreForUser(userId) {
  return prisma.store.findFirst({ where: { userId } });
}

// 1. GET HANDLER — Fetches a vendor's specific rental units
export async function GET(request) {
  try {
    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = checkRateLimit(`store-rentals:${ip}`, 60, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized. Please log in again." }, { status: 401 });
    }

    const store = await getStoreForUser(userId);
    if (!store) {
      return NextResponse.json({ rentals: [] }, { status: 200 });
    }

    const rentals = await prisma.product.findMany({
      where: { storeId: store.id, category: "KENYAN_RENTAL_HOUSES" },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ rentals }, { status: 200 });
  } catch (error) {
    console.error("🚨 GET rentals error:", error);
    return NextResponse.json({ error: "Failed to load rentals" }, { status: 500 });
  }
}

// 2. POST HANDLER — Validates and pushes new rental files/metadata to ImageKit and database
export async function POST(request) {
  try {
    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = checkRateLimit(`store-rentals:${ip}`, 10, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized. Valid landlord session required." }, { status: 401 });
    }

    const store = await getStoreForUser(userId);
    if (!store) {
      return NextResponse.json({ error: "Active store manager profile not found." }, { status: 404 });
    }

    const formData = await request.formData();

    const name = sanitize(formData.get("name"));
    const description = sanitize(formData.get("description"));
    const location = sanitize(formData.get("location")) || "Eldoret";
    const price = parseFloat(formData.get("price") || "0");

    const bedrooms = formData.get("bedrooms") ? parseInt(formData.get("bedrooms")) : null;
    const bathrooms = formData.get("bathrooms") ? parseInt(formData.get("bathrooms")) : null;
    const viewingFee = formData.get("viewingFee") ? parseFloat(formData.get("viewingFee")) : 200.0;

    if (!name || !description || price <= 0) {
      return NextResponse.json({ error: "Missing required property entry elements." }, { status: 400 });
    }

    const imageFiles = [];
    for (const [key, value] of formData.entries()) {
      if (key.startsWith("images") && value && typeof value === "object" && "arrayBuffer" in value) {
        imageFiles.push(value);
      }
    }

    const uploadedImages = [];
    for (const image of imageFiles) {
      const buffer = Buffer.from(await image.arrayBuffer());
      const response = await imagekit.upload({
        file: buffer,
        fileName: `rental-${Date.now()}-${image.name}`,
        folder: "products/rentals",
      });

      const optimizedUrl = imagekit.url({
        path: response.filePath,
        transformation: [{ quality: "auto" }, { format: "webp" }, { width: "1000" }],
      });
      uploadedImages.push(optimizedUrl);
    }

    const newRental = await prisma.product.create({
      data: {
        name,
        description,
        price,
        mrp: price,
        category: "KENYAN_RENTAL_HOUSES",
        subCategory: "Rental Listing",
        type: "IN_PERSON_SESSION",
        isAvailable: true,
        images: uploadedImages,
        storeId: store.id,
        location,
        bedrooms,
        bathrooms,
        viewingFee,
      },
    });

    return NextResponse.json({ message: "Rental property listed successfully", rental: newRental }, { status: 201 });
  } catch (error) {
    console.error("🚨 POST rental creation error:", error);
    return NextResponse.json({ error: "Failed to create rental listing" }, { status: 500 });
  }
}

// 3. PATCH HANDLER — Modifies vacancy availability statuses safely 
export async function PATCH(request) {
  try {
    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = checkRateLimit(`store-rentals:${ip}`, 30, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const store = await getStoreForUser(userId);
    if (!store) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }

    const { rentalId, isAvailable } = await request.json();

    await prisma.product.updateMany({
      where: { id: rentalId, storeId: store.id },
      data: { isAvailable: Boolean(isAvailable) },
    });

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error("PATCH rental error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
