import prisma from "@/lib/prisma";
import { getAuth } from "@clerk/nextjs/server";
import imagekit from "@/configs/imageKit";
import { NextResponse } from "next/server";

const entertainmentTypes = ["DIGITAL_DOWNLOAD", "LIVE_STREAM_EVENT", "IN_PERSON_SESSION", "SUBSCRIPTION"];
const mainCategories = ["DRAMA_AND_THEATER", "MUSIC", "DANCE", "FILM_AND_MEDIA", "LIVE_ENTERTAINMENT", "COACHING_AND_MASTERCLASSES"];

export async function POST(request) {
    try {
        const { userId } = await getAuth({ req: request });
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

        const store = await prisma.store.findFirst({
            where: { userId: userId, status: "approved" }
        });

        if (!store) {
            return NextResponse.json({ error: "Store not found or not approved" }, { status: 403 });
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
                storeId: store.id
            }
        });

        return NextResponse.json({ message: "Product created successfully", product }, { status: 201 });
    } catch (error) {
        console.error("Product creation error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}