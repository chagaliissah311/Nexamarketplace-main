import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAuth } from "@clerk/nextjs/server";
import imagekit from "@/configs/imageKit";

// Clean string optimization helper
function sanitize(value) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001F\u007F]/g, "").trim();
}

export async function GET(request) {
  try {
    const { userId } = await getAuth(request);
    if (!userId) {
      console.warn("⚠️ GET Request Rejected: Unauthenticated user context.");
      return NextResponse.json({ error: "Unauthorized. Please log in again." }, { status: 401 });
    }

    const store = await prisma.store.findFirst({ where: { userId } });
    if (!store) return NextResponse.json({ rentals: [] }, { status: 200 });

    const rentals = await prisma.product.findMany({
      where: { storeId: store.id, category: "KENYAN_RENTAL_HOUSES" },
      orderBy: { createdAt: "desc" }
    });

    return NextResponse.json({ rentals });
  } catch (error) {
    console.error("🚨 GET Auth exception:", error);
    return NextResponse.json({ error: "Authentication Processing Failure" }, { status: 401 });
  }
}

export async function POST(request) {
  let userId;
  try {
    // 1. Intercept context token parsing right at entry
    const authContext = await getAuth(request);
    userId = authContext.userId;

    if (!userId) {
      console.warn("⚠️ POST Request Rejected: Missing or invalid token initialization.");
      return NextResponse.json({ error: "Unauthorized. Valid landlord session required." }, { status: 401 });
    }
  } catch (authError) {
    console.error("🚨 Clerk critical decryption exception:", authError);
    return NextResponse.json({ error: "Session validation context expired." }, { status: 401 });
  }

  try {
    // 2. Verify the user operates an active store footprint
    const store = await prisma.store.findFirst({ where: { userId } });
    if (!store) {
      return NextResponse.json({ error: "Active store manager profile not found." }, { status: 404 });
    }

    const formData = await request.formData();

    // 3. Gather form inputs
    const name = sanitize(formData.get("name"));
    const description = sanitize(formData.get("description"));
    const location = sanitize(formData.get("location")) || "Eldoret";
    const price = parseFloat(formData.get("price") || "0");
    
    // Parsed properties pointing strictly to your verified database schema
    const bedrooms = formData.get("bedrooms") ? parseInt(formData.get("bedrooms")) : null;
    const bathrooms = formData.get("bathrooms") ? parseInt(formData.get("bathrooms")) : null;
    const viewingFee = formData.get("viewingFee") ? parseFloat(formData.get("viewingFee")) : 200.0;

    if (!name || !description || price <= 0) {
      return NextResponse.json({ error: "Missing required property entry elements." }, { status: 400 });
    }

    // 4. Process multi-part image streams
    const imageFiles = [];
    for (const [key, value] of formData.entries()) {
      if (key.startsWith("images") && value && typeof value === "object" && "arrayBuffer" in value) {
        imageFiles.push(value);
      }
    }

    // 5. Send images to ImageKit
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

    // 6. Direct record insertion leveraging the updated database model attributes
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
        viewingFee
      },
    });

    return NextResponse.json({ message: "Rental property listed successfully", rental: newRental }, { status: 201 });

  } catch (error) {
    console.error("🚨 POST rental creation error:", error);
    return NextResponse.json({ error: "Internal Server Error", details: error.message }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const { userId } = await getAuth(request);
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { rentalId, isAvailable } = await request.json();
    
    const store = await prisma.store.findFirst({ where: { userId } });
    if (!store) return NextResponse.json({ error: "Store not found" }, { status: 404 });

    await prisma.product.updateMany({
      where: { 
        id: rentalId, 
        storeId: store.id 
      },
      data: { 
        isAvailable: Boolean(isAvailable) 
      }
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("PATCH rental error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}