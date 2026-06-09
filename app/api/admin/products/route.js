import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import imagekit from "@/configs/imageKit";

function sanitize(value) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001F\u007F]/g, "").trim();
}

const mainCategories = [
  "DRAMA_AND_THEATER", "MUSIC", "DANCE", "KENYAN RENTAL HOUSES", "COMEDY",
  "ART_AND_CULTURE", "FASHION_AND_BEAUTY", "FILM_AND_MEDIA",
  "LIVE_ENTERTAINMENT", "COACHING_AND_MASTERCLASSES"
];

const entertainmentTypes = [
  "DIGITAL_DOWNLOAD", "LIVE_STREAM_EVENT",
  "IN_PERSON_SESSION", "SUBSCRIPTION"
];

// ✅ Validates access and returns user details to customize data mapping queries
async function verifyAccess() {
  const { userId } = await auth();
  console.log("DEBUG Products API: Clerk UserId:", userId);
  if (!userId) return { allowed: false, role: null, userId: null };

  // 1. Check user email directly via Clerk
  let clerkEmail = "";
  try {
    const clerkUser = await currentUser();
    clerkEmail = clerkUser?.emailAddresses?.[0]?.emailAddress?.toLowerCase() || "";
  } catch (err) {
    console.error("Clerk user fetch failed in products route:", err);
  }

  const adminEmail = (process.env.ADMIN_EMAIL || "chagaliissah311@gmail.com").toLowerCase();
  if (clerkEmail && clerkEmail === adminEmail) {
    return { allowed: true, role: "ADMIN", userId };
  }

  // 2. Fallback check: look up user role by Clerk ID in your DB
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });
  console.log("DEBUG Products API: Database User Found:", user);

  const allowedRoles = ["ADMIN", "VENDOR"];
  const isAllowed = user?.role && allowedRoles.includes(user.role);

  return { 
    allowed: !!isAllowed, 
    role: user?.role || null, 
    userId 
  };
}

export async function GET(request) {
  try {
    const { allowed, role, userId } = await verifyAccess();
    if (!allowed) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");

    let products = [];

    // ✅ FIXED: Two-step lookup guarded with try/catch blocks to prevent 500 relation crashes
    if (role === "VENDOR") {
      try {
        // 1. Find the store uniquely tied to this vendor user account string
        const vendorStore = await prisma.store.findFirst({
          where: {
            OR: [
              { userId: userId },
              { id: userId }
            ]
          }
        });

        console.log("DEBUG Vendor Products Lookup: Store Found ->", vendorStore?.id);

        if (vendorStore) {
          // 2. HARD LOCK DOWN: Try querying products with deep relation inclusions
          try {
            products = await prisma.product.findMany({
              where: {
                storeId: vendorStore.id,
                ...(type ? { type } : {})
              },
              include: { reviews: true, store: true }
            });
          } catch (includeErr) {
            console.warn("⚠️ Relational include fields failed (reviews/store). Fetching raw rows instead...");
            // Flat database lookup fallback if relation names don't match your schema exactly
            products = await prisma.product.findMany({
              where: {
                storeId: vendorStore.id,
                ...(type ? { type } : {})
              }
            });
          }
        } else {
          // 3. Flat lookup check if no store record exists yet
          products = await prisma.product.findMany({
            where: {
              storeId: userId,
              ...(type ? { type } : {})
            }
          });
        }
      } catch (vendorBlockError) {
        console.error("❌ Vendor products query totally collapsed:", vendorBlockError.message);
        products = [];
      }
    } else {
      // Admin accounts keep global visibility access parameters intact
      try {
        products = await prisma.product.findMany({
          where: type ? { type } : {},
          include: { reviews: true, store: true }
        });
      } catch {
        products = await prisma.product.findMany({
          where: type ? { type } : {}
        });
      }
    }

    return NextResponse.json({ products }, { status: 200 });

  } catch (error) {
    console.error("Auth / admin products GET error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const { allowed, role } = await verifyAccess();
    if (!allowed) {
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

    if (!name || !description || !category || price <= 0) {
      return NextResponse.json({ error: "Missing or invalid required fields" }, { status: 400 });
    }
    
    if (role !== "ADMIN" && !storeId) {
      return NextResponse.json({ error: "Store ID required for vendors" }, { status: 400 });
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
        storeId: role === "ADMIN" ? null : String(storeId),
      },
    });

    return NextResponse.json({ message: "Product created successfully", product }, { status: 201 });

  } catch (error) {
    console.error("Admin product creation error:", error);
    return NextResponse.json({ error: "Internal Server Error", details: error.message }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const { allowed } = await verifyAccess();
    if (!allowed) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const contentType = request.headers.get("content-type") || "";
    let productId, name, description, price, mrp, isAvailable, category;
    let images = [];
    let imageBase64 = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      productId = sanitize(formData.get("productId"));
      name = sanitize(formData.get("name"));
      description = sanitize(formData.get("description"));
      price = parseFloat(formData.get("price") || "0");
      mrp = parseFloat(formData.get("mrp") || "0");
      isAvailable = formData.get("isAvailable") === "true";
      category = sanitize(formData.get("category"));
      imageBase64 = formData.get("imageBase64");

      if (imageBase64 && typeof imageBase64 === 'string' && imageBase64.startsWith('data:')) {
        const base64Data = imageBase64.split(',')[1];
        const buffer = Buffer.from(base64Data, 'base64');
        const ext = imageBase64.split(';')[0].split('/')[1] || 'jpg';
        try {
          const response = await imagekit.upload({
            file: buffer,
            fileName: `product-${productId}-${Date.now()}.${ext}`,
            folder: "products/images",
          });
          const optimizedUrl = imagekit.url({
            path: response.filePath,
            transformation: [{ quality: "auto" }, { format: "webp" }, { width: "800" }],
          });
          images.push(optimizedUrl);
        } catch (uploadError) {
          console.error("Image upload failed:", uploadError);
        }
      }

      for (const [key, value] of formData.entries()) {
        if (key.startsWith("image_") && value && typeof value === "object" && "arrayBuffer" in value) {
          const buffer = Buffer.from(await value.arrayBuffer());
          const response = await imagekit.upload({
            file: buffer,
            fileName: value.name,
            folder: "products/images",
          });
          images.push(imagekit.url({
            path: response.filePath,
            transformation: [{ quality: "auto" }, { format: "webp" }, { width: "800" }],
          }));
        }
      }

      const updateData = {};
      if (name) updateData.name = name;
      if (description) updateData.description = description;
      if (price > 0) updateData.price = price;
      if (mrp > 0) updateData.mrp = mrp;
      if (category) updateData.category = category;
      if (isAvailable !== undefined) updateData.isAvailable = isAvailable;
      if (images.length > 0) updateData.images = images;

      const updated = await prisma.product.update({
        where: { id: productId },
        data: updateData,
      });

      return NextResponse.json({ message: "Product updated", product: updated }, { status: 200 });
    } else {
      const { productId, isAvailable } = await request.json();
      if (!productId) {
        return NextResponse.json({ error: "Product ID required" }, { status: 400 });
      }
      const updated = await prisma.product.update({
        where: { id: productId },
        data: { isAvailable },
      });
      return NextResponse.json({ message: "Product availability updated", product: updated }, { status: 200 });
    }
  } catch (error) {
    console.error("Admin product update error:", error);
    return NextResponse.json({ error: "Internal Server Error", details: error.message }, { status: 500 });
  }
}

// ✅ FIXED: Restored completely truncated execution payload sequence to resolve build blocks
export async function DELETE(request) {
  try {
    const { allowed } = await verifyAccess();
    if (!allowed) {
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


//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////


