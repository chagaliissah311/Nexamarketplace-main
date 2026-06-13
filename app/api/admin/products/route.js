import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import imagekit from "@/configs/imageKit";
import { algoliasearch } from "algoliasearch";

// 🚀 Safe Lazy Algolia Initialization Wrapper (Prevents root-level initialization crashes)
function getAlgoliaClient() {
  const appId = process.env.NEXT_PUBLIC_ALGOLIA_APP_ID;
  const adminKey = process.env.ALGOLIA_ADMIN_API_KEY;

  if (!appId || !adminKey) {
    console.warn("⚠️ Algolia Warning: Missing environment variables. Search sync step skipped.");
    return null;
  }
  return algoliasearch(appId, adminKey);
}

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

async function verifyAccess() {
  const { userId } = await auth();
  if (!userId) return { allowed: false, role: null, userId: null };

  let clerkEmail = "";
  try {
    const clerkUser = await currentUser();
    clerkEmail = clerkUser?.emailAddresses?.[0]?.emailAddress?.toLowerCase() || "";
  } catch {
    // silently ignore Clerk fetch failures
  }

  const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase();
  if (adminEmail && clerkEmail === adminEmail) {
    return { allowed: true, role: "ADMIN", userId };
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });

  const allowedRoles = ["ADMIN", "VENDOR"];
  const isAllowed = user?.role && allowedRoles.includes(user.role);

  return {
    allowed: !!isAllowed,
    role: user?.role || "USER",
    userId
  };
}

// 🔄 Helper function to sync product object to Algolia Index
async function syncToAlgolia(productId) {
  try {
    const client = getAlgoliaClient();
    if (!client) return; // Safely skip execution if keys are unpopulated

    const fullProduct = await prisma.product.findUnique({
      where: { id: productId },
      include: { store: true }
    });

    if (!fullProduct) return;

    await client.saveObject({
      indexName: "products", 
      body: {
        objectID: fullProduct.id,
        name: fullProduct.name,
        description: fullProduct.description,
        category: fullProduct.category,
        subCategory: fullProduct.subCategory,
        type: fullProduct.type,
        price: fullProduct.price,
        mrp: fullProduct.mrp, 
        isAvailable: fullProduct.isAvailable,
        eventDate: fullProduct.eventDate,
        storeId: fullProduct.storeId,
        images: fullProduct.images,
        storeName: fullProduct.store?.name || "Nexa Vendor",
        updatedAt_timestamp: Math.floor(new Date(fullProduct.updatedAt).getTime() / 1000)
      }
    });
    console.log(`✨ Algolia sync successful for product: ${productId}`);
  } catch (algoliaError) {
    console.error("🚨 Algolia Sync Failed:", algoliaError);
  }
}

// 🗑️ Helper function to explicitly remove an item from the search index
async function removeFromAlgolia(productId) {
  try {
    const client = getAlgoliaClient();
    if (!client) return;

    await client.deleteObject({
      indexName: "products",
      objectID: String(productId)
    });
    console.log(`🗑️ Algolia record removed for product: ${productId}`);
  } catch (algoliaError) {
    console.error("🚨 Algolia Deletion Trigger Failed:", algoliaError);
  }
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
    const filterStoreId = searchParams.get("storeId");

    try {
      if (role === "VENDOR") {
        const vendorStore = await prisma.store.findUnique({
          where: { userId: userId }
        });

        if (!vendorStore) {
          return NextResponse.json({ products: [] }, { status: 200 });
        }

        products = await prisma.product.findMany({
          where: {
            storeId: vendorStore.id,
            ...(type ? { type } : {}),
            ...(searchParams.get("category") ? { category: searchParams.get("category") } : {})
          },
          include: { rating: true, store: true }
        });
      } else {
        products = await prisma.product.findMany({
          where: {
            ...(filterStoreId ? { storeId: filterStoreId } : {}),
            ...(type ? { type } : {}),
            ...(searchParams.get("category") ? { category: searchParams.get("category") } : {})
          },
          include: { rating: true, store: true }
        });
      }
    } catch (prismaError) {
      console.error("🚨 Prisma query failed:", prismaError);
      return NextResponse.json({ error: `Database error: ${prismaError.message}` }, { status: 500 });
    }

    return NextResponse.json({ products }, { status: 200 });

  } catch (error) {
    console.error("🚨 Products GET Fetch Error:", error);
    const message = error?.message || "Internal Server Error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const { allowed, role, userId } = await verifyAccess();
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
    
    let storeId       = sanitize(formData.get("storeId"));

    if (!name || !description || !category || price <= 0) {
      return NextResponse.json({ error: "Missing or invalid required fields" }, { status: 400 });
    }

    if (role === "VENDOR") {
      const vendorStore = await prisma.store.findUnique({
        where: { userId: userId }
      });
      if (!vendorStore) {
        return NextResponse.json({ error: "Vendor store configuration profile not found." }, { status: 404 });
      }
      storeId = vendorStore.id;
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

    await syncToAlgolia(product.id);

    return NextResponse.json({ message: "Product created successfully", product }, { status: 201 });

  } catch (error) {
    console.error("🚨 Product creation failure:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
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
        } catch {
          // fallback silently
        }
      }

      for (const [key, value] of formData.entries()) {
        if (key.startsWith("image_") && value && typeof value === "object" && "arrayBuffer" in value) {
          const buffer = Buffer.from(await value.arrayBuffer());
          const response = await imagekit.upload({
            file: value.name,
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

      if (!productId) {
        return NextResponse.json({ error: "Product ID required" }, { status: 400 });
      }

      const { imageUrl, status, tagBg, manifesto, ...validFields } = updateData;  

      const cleanUpdateData = {
        ...validFields,
        ...(imageUrl && { images: [imageUrl] }),
        ...(status !== undefined && { 
          isAvailable: status === "IN_STOCK" || status === "Available" || status === true 
        }),
        ...(category && { 
          category: category.toUpperCase().replace(/[\s&]+/g, '_') 
        }),
      };

      try {
        const updated = await prisma.product.update({
          where: { id: productId },
          data: cleanUpdateData,
        });

        await syncToAlgolia(updated.id);

        return NextResponse.json({ message: "Product updated", product: updated }, { status: 200 });
      } catch (prismaError) {
        if (prismaError.code === "P2025") {
          return NextResponse.json({ error: `Product update failed: No record found.` }, { status: 404 });
        }
        throw prismaError;
      }

    } else {
      // 🌟 FIXED: Captures payload variants seamlessly whether rentalId or productId is passed
      const body = await request.json();
      const targetId = body.productId || body.rentalId;
      const isAvailableToggle = body.isAvailable;

      if (!targetId) {
        return NextResponse.json({ error: "Product ID (or rentalId) is required" }, { status: 400 });
      }

      const updated = await prisma.product.update({
        where: { id: targetId },
        data: { isAvailable: isAvailableToggle },
      });

      await syncToAlgolia(updated.id);

      return NextResponse.json({ message: "Product availability updated", product: updated }, { status: 200 });
    }
  } catch (error) {
    console.error("🚨 CRITICAL PRODUCT PATCH CRASH ERROR:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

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

    await removeFromAlgolia(productId);

    return NextResponse.json({ message: "Product deleted successfully" }, { status: 200 });
  } catch (error) {
    console.error("🚨 Product deletion error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}