import prisma from "@/lib/prisma";
import { getAuth } from "@clerk/nextjs/server";
import imagekit from "@/configs/imageKit";
import { NextResponse } from "next/server";

const entertainmentTypes = ["DIGITAL_DOWNLOAD", "LIVE_STREAM_EVENT", "IN_PERSON_SESSION", "SUBSCRIPTION"];
const mainCategories = ["DRAMA_AND_THEATER", "MUSIC", "DANCE", "FILM_AND_MEDIA", "LIVE_ENTERTAINMENT", "COACHING_AND_MASTERCLASSES"];

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '15mb',
    },
  }
};

export async function GET(request) {
    try {
       const { searchParams } = new URL(request.url);
       const search = searchParams.get("search") || "";
       const category = searchParams.get("category") || null;
       const storeId = searchParams.get("storeId") || null;
       const isAvailable = searchParams.get("isAvailable");
       const type = searchParams.get("type") || null;

       let where = {};

       if (search) {
         where = {
           ...where,
           name: { contains: search, mode: "insensitive" }
         };
       }

       if (category && category !== "ALL") {
         where = {
           ...where,
           category: category
         };
       }

       if (type && type !== "ALL") {
         where = {
           ...where,
           type: type
         };
       }

       if (storeId) {
         where = {
           ...where,
           storeId: storeId
         };
       }

       if (isAvailable !== null && isAvailable !== undefined) {
         where = {
           ...where,
           isAvailable: isAvailable === "true"
         };
       }

       let products;
       try {
         // Try to fetch with store and rating included
         products = await prisma.product.findMany({
           where,
           orderBy: { createdAt: "desc" },
           include: { 
             store: true,
             rating: true
           }
         });
       } catch (includeError) {
         console.warn("Failed to include store and rating, fetching without", includeError);
         // Fallback to fetching without include
         products = await prisma.product.findMany({
           where,
           orderBy: { createdAt: "desc" }
         });
       }

      return NextResponse.json({ products }, { status: 200 });
    } catch (error) {
      console.error("Admin products fetch error:", error);
      return NextResponse.json({ error: "Internal Server Error", details: error.message }, { status: 500 });
    }
  }

export async function POST(request) {
  try {
    const { userId } = getAuth(request);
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
    const isAvailable = formData.get("isAvailable") === "true";
    const eventDate = formData.get("eventDate");
    const maxCapacity = formData.get("maxCapacity") ? parseInt(formData.get("maxCapacity")) : null;
    const downloadUrl = formData.get("downloadUrl") || null;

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

    const uploadedImages = [];
    for (const image of imageFiles) {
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
        storeId: null
      }
    });

    return NextResponse.json({ message: "Product created successfully", product }, { status: 201 });
   } catch (error) {
     console.error("Admin product creation error:", error);
     return NextResponse.json({ error: "Internal Server Error", details: error.message }, { status: 500 });
   }
}

export async function PATCH(request) {
  try {
    const { userId } = getAuth(request);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { productId, isAvailable, name, description, price, category, subCategory, type, eventDate, maxCapacity, downloadUrl } = await request.json();

    if (!productId) {
      return NextResponse.json({ error: "Product ID is required" }, { status: 400 });
    }

    // Verify product exists
    const existingProduct = await prisma.product.findUnique({
      where: { id: productId }
    });

    if (!existingProduct) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const updateData = {};
    if (isAvailable !== undefined) updateData.isAvailable = isAvailable;
    if (name !== undefined) updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (price !== undefined) updateData.price = price;
    if (category !== undefined) updateData.category = category;
    if (subCategory !== undefined) updateData.subCategory = subCategory;
    if (type !== undefined) updateData.type = type;
    if (eventDate !== undefined) updateData.eventDate = eventDate ? new Date(eventDate) : null;
    if (maxCapacity !== undefined) updateData.maxCapacity = maxCapacity;
    if (downloadUrl !== undefined) updateData.downloadUrl = downloadUrl;

    const updatedProduct = await prisma.product.update({
      where: { id: productId },
      data: updateData
    });

    return NextResponse.json({ message: "Product updated", product: updatedProduct }, { status: 200 });
   } catch (error) {
     console.error("Admin product update error:", error);
     return NextResponse.json({ error: "Internal Server Error", details: error.message }, { status: 500 });
   }
}

export async function DELETE(request) {
  try {
    const { userId } = getAuth(request);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { productId } = await request.json();

    if (!productId) {
      return NextResponse.json({ error: "Product ID is required" }, { status: 400 });
    }

    // Verify product exists
    const existingProduct = await prisma.product.findUnique({
      where: { id: productId }
    });

    if (!existingProduct) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    await prisma.product.delete({
      where: { id: productId }
    });

    return NextResponse.json({ message: "Product deleted" }, { status: 200 });
   } catch (error) {
     console.error("Admin product delete error:", error);
     return NextResponse.json({ error: "Internal Server Error", details: error.message }, { status: 500 });
   }
}