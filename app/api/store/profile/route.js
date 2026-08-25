import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import logger from '@/lib/logger'
import { validateUploadFile } from '@/lib/mediaUploadValidation'

const log = logger.child({ route: '/api/store/profile' })

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const store = await prisma.store.findFirst({
      where: { userId },
      select: {
        id: true,
        name: true,
        username: true,
        description: true,
        logo: true,
        bannerImage: true,
        gallery: true,
        email: true,
        contact: true,
        address: true,
        town: true,
        city: true,
        subCounty: true,
        websiteUrl: true,
        storeType: true,
        status: true,
        isActive: true,
      },
    });

    if (!store) {
      return NextResponse.json({ store: null }, { status: 200 });
    }

    const vendorBalance = await prisma.vendorBalance.findUnique({
      where: { userId },
      select: { balance: true, heldAmount: true },
    });

    const toNumber = (value) => {
      const num = Number(value);
      return Number.isFinite(num) ? num : 0;
    };

    return NextResponse.json({
      store: {
        ...store,
        vendorBalance: vendorBalance
          ? { balance: toNumber(vendorBalance.balance), heldAmount: toNumber(vendorBalance.heldAmount) }
          : { balance: 0, heldAmount: 0 },
      },
    }, { status: 200 });
  } catch (error) {
    log.error({ err: error }, 'Store profile fetch failed');
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const store = await prisma.store.findFirst({
      where: { userId },
    });

    if (!store) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }

    const contentType = request.headers.get("content-type") || "";
    let updateData = {};

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      updateData = {
        name: String(formData.get("name") || store.name),
        description: String(formData.get("description") || store.description),
        email: String(formData.get("email") || store.email),
        contact: String(formData.get("contact") || store.contact),
        address: String(formData.get("address") || store.address),
        town: String(formData.get("town") || store.town || ""),
        city: String(formData.get("city") || store.city || ""),
        subCounty: String(formData.get("subCounty") || store.subCounty || ""),
      };
      const bannerFile = formData.get("bannerImage");
      if (bannerFile && typeof bannerFile === "object" && "arrayBuffer" in bannerFile) {
        updateData.bannerImage = await uploadToImageKit(bannerFile, "stores/banners");
      }

      const galleryFiles = [];
      for (const [key, value] of formData.entries()) {
        if (key.startsWith("gallery_") && value && typeof value === "object" && "arrayBuffer" in value) {
          galleryFiles.push(value);
        }
      }
      if (galleryFiles.length > 0) {
        const urls = [];
        for (const file of galleryFiles) {
          urls.push(await uploadToImageKit(file, "stores/gallery"));
        }
        updateData.gallery = urls;
      }
    } else {
      const body = await request.json();
      updateData = {
        name: body.name ?? store.name,
        description: body.description ?? store.description,
        email: body.email ?? store.email,
        contact: body.contact ?? store.contact,
        address: body.address ?? store.address,
        town: body.town ?? store.town ?? "",
        city: body.city ?? store.city ?? "",
        subCounty: body.subCounty ?? store.subCounty ?? "",
        websiteUrl: body.websiteUrl ?? store.websiteUrl ?? "",
      };
      if (body.bannerImage) updateData.bannerImage = body.bannerImage;
      if (body.gallery) updateData.gallery = body.gallery;
    }

    const updated = await prisma.store.update({
      where: { id: store.id },
      data: updateData,
      select: {
        id: true,
        name: true,
        username: true,
        description: true,
        logo: true,
        bannerImage: true,
        gallery: true,
        email: true,
        contact: true,
        address: true,
        websiteUrl: true,
      },
    });

    return NextResponse.json({ store: updated }, { status: 200 });
  } catch (error) {
    log.error({ err: error }, 'Store profile update failed');
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

async function uploadToImageKit(file, folder) {
  try {
    const validation = validateUploadFile(file, { allowedTypes: ["image/jpeg", "image/png", "image/webp", "image/gif"], maxSizeBytes: 10 * 1024 * 1024, fieldName: file.name || "image" });
    if (!validation.ok) {
      throw new Error(validation.error);
    }

    const imagekit = (await import("@/configs/imageKit")).default;
    const buffer = Buffer.from(await file.arrayBuffer());
    const response = await imagekit.upload({
      file: buffer,
      fileName: `${folder}/${Date.now()}-${file.name || "file"}`,
      folder,
    });
    return response.filePath;
  } catch (error) {
    log.error({ err: error }, 'ImageKit upload failed');
    throw new Error("Failed to upload image");
  }
}
