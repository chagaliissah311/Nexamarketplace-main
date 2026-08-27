import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import logger from '@/lib/logger'

const log = logger.child({ route: '/api/store/profile' })

function trustedImageUrl(value) {
  try {
    const url = new URL(String(value));
    return url.protocol === 'https:' && url.hostname === 'ik.imagekit.io' && url.href.length <= 2048 ? url.href : null;
  } catch { return null; }
}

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
      return NextResponse.json({ error: "Upload images directly, then submit JSON metadata" }, { status: 415 });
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
      if (body.bannerImage) {
        const bannerImage = trustedImageUrl(body.bannerImage);
        if (!bannerImage) return NextResponse.json({ error: "Invalid banner image URL" }, { status: 400 });
        updateData.bannerImage = bannerImage;
      }
      if (body.gallery) {
        if (!Array.isArray(body.gallery) || body.gallery.length > 8) return NextResponse.json({ error: "Invalid gallery" }, { status: 400 });
        const gallery = body.gallery.map(trustedImageUrl).filter(Boolean);
        if (gallery.length !== body.gallery.length) return NextResponse.json({ error: "Invalid gallery image URL" }, { status: 400 });
        updateData.gallery = gallery;
      }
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

