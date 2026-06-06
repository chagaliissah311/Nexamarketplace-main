import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth"; // Adjust this path based on where requireAdmin is located
import prisma from "@/lib/prisma";         // Adjust this path based on your Prisma client setup
import imagekit from "@/configs/imageKit";    // Adjust this path based on your ImageKit setup

// Base arrays for validation checks
const mainCategories = ["THEATRE", "CONCERT", "CINEMA", "STANDUP"]; // Replace with your actual category strings
const entertainmentTypes = ["IN_PERSON_SESSION", "DIGITAL_DOWNLOAD"]; // Replace with your actual types

// ==========================================
// 1. GET HANDLER (Fixes the 405 error)
// ==========================================
export async function GET(request) {
  try {
    // Wrap requireAdmin inside try-catch to intercept Clerk context exceptions safely
    const authResult = await requireAdmin(request);
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.reason }, { status: 401 });
    }

    // Parse query parameters
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");

    // Build conditional query filters
    const queryOptions = {};
    if (type) {
      queryOptions.where = { type: type };
    }

    // Pull products from your Prisma database
    const products = await prisma.product.findMany(queryOptions);

    // Return structured object matching ticketEvents state expectation: data?.products
    return NextResponse.json({ products }, { status: 200 });

  } catch (error) {
    console.error("Auth / admin products GET error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

// ==========================================
// 2. POST HANDLER (Your existing logic)
// ==========================================
export async function POST(request) {
  try {
    const authResult = await requireAdmin(request);
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.reason }, { status: 401 });
    }

    const formData = await request.formData();

    const name = formData.get("name");
    const description = formData.get("description");
    const mrp = parseFloat(formData.get("mrp") || "0");
    const price = parseFloat(formData.get("price") || "0");
    const category = formData.get("category");
    const subCategory = formData.get("subCategory");
    const type = formData.get("type") || "DIGITAL_DOWNLOAD";
    const isAvailable = formData.get("isAvailable") === "true";
    const eventDate = formData.get("eventDate");
    const maxCapacity = formData.get("maxCapacity") ? parseInt(formData.get("maxCapacity")) : null;
    const downloadUrl = formData.get("downloadUrl") || null;
    const storeId = formData.get("storeId"); 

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
