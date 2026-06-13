import prisma from "@/lib/prisma";
import { getAuth } from "@clerk/nextjs/server";
import imagekit from "@/configs/imageKit";
import { NextResponse } from "next/server";
import { productDummyData } from "@/assets/assets";

const entertainmentTypes = ["DIGITAL_DOWNLOAD", "LIVE_STREAM_EVENT", "IN_PERSON_SESSION", "SUBSCRIPTION"];
const mainCategories = [
  "DRAMA_AND_THEATER",
  "KENYAN_RENTAL_HOUSES",
  "MUSIC",
  "DANCE",
  "FILM_AND_MEDIA",
  "LIVE_ENTERTAINMENT",
  "COACHING_AND_MASTERCLASSES"
];

export async function GET(request) {
    try {
        const { userId } = await getAuth({ req: request });
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        try {
            const store = await prisma.store.findFirst({
                where: { userId: userId, status: "approved" }
            });

            if (!store) {
                return NextResponse.json({ products: [] }, { status: 200 });
            }

            const products = await prisma.product.findMany({
                where: { storeId: store.id },
                orderBy: { createdAt: "desc" },
                include: { rating: true }
            });

            return NextResponse.json({ products }, { status: 200 });
        } catch (dbError) {
            // Database not ready, return empty
            return NextResponse.json({ products: [] }, { status: 200 });
        }
    } catch (error) {
        console.error("Product list error:", error);
        return NextResponse.json({ products: [] }, { status: 500 });
    }
}

export async function POST(request) {
    try {
const { userId } = await getAuth(request);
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
        const isAvailable = formData.get("isAvailable") === "true" || formData.get("isAvailable") === "on";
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

        const store = await prisma.store.findFirst({
            where: { userId: userId, status: "approved" }
        }).catch(() => null);

        if (!store) {
            return NextResponse.json({ error: "No approved store found. Please create a store and wait for approval." }, { status: 403 });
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
                storeId: store?.id || null
            }
        });

        return NextResponse.json({ message: "Product created successfully", product }, { status: 201 });
    } catch (error) {
        console.error("Store product creation error:", error);
        return NextResponse.json({ 
            error: "Failed to create product", 
            details: error.message,
            // Include validation hints for debugging
            hint: !name ? "name missing" : !description ? "description missing" : !category ? "category missing" : price <= 0 ? "price must be > 0" : "unknown error"
        }, { status: 500 });
    }
}

export async function DELETE(request) {
    try {
        const { userId } = await getAuth({ req: request });
        const { productId } = await request.json();
        
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }
  
        const store = await prisma.store.findFirst({
            where: { userId: userId, status: "approved" }
        });
  
        if (!store) {
            return NextResponse.json({ error: "Store not found" }, { status: 404 });
        }
  
        const product = await prisma.product.findFirst({
            where: { id: productId, storeId: store.id }
        });
  
        if (!product) {
            return NextResponse.json({ error: "Product not found" }, { status: 404 });
        }
  
        await prisma.product.delete({
            where: { id: productId }
        });
  
        return NextResponse.json({ message: "Product deleted" }, { status: 200 });
    } catch (error) {
        console.error("Product delete error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

export async function PATCH(request) {
    try {
        const { userId } = await getAuth({ req: request });
        const { productId, isAvailable, name, description, price } = await request.json();
        
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }
  
        const store = await prisma.store.findFirst({
            where: { userId: userId, status: "approved" }
        });
  
        if (!store) {
            return NextResponse.json({ error: "Store not found" }, { status: 404 });
        }
  
        const updateData = {};
        if (isAvailable !== undefined) updateData.isAvailable = isAvailable;
        if (name !== undefined) updateData.name = name;
        if (description !== undefined) updateData.description = description;
        if (price !== undefined) updateData.price = price;
  
        const updatedProduct = await prisma.product.update({
            where: { id: productId },
            data: updateData
        });
  
        return NextResponse.json({ message: "Product updated", product: updatedProduct }, { status: 200 });
    } catch (error) {
        console.error("Product update error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}