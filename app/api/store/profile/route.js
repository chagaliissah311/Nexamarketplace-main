import { getCurrentAccessibleStore, getStoreProfileForViewer, saveOwnerStoreProfile } from "@/modules/stores";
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

export async function GET(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const activeStore = await getCurrentAccessibleStore(userId, request);
    if (!activeStore) {
      if (!new URL(request.url).searchParams.has("storeId")) return NextResponse.json({ store: null }, { status: 200 });
      return NextResponse.json({ error: "Store not found or access denied" }, { status: 403 });
    }
    const store = await getStoreProfileForViewer(userId, activeStore.id);

    if (!store) {
      return NextResponse.json({ store: null }, { status: 200 });
    }

    return NextResponse.json({ store }, { status: 200 });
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

    const activeStore = await getCurrentAccessibleStore(userId, request);
    if (!activeStore) return NextResponse.json({ error: "Store not found or access denied" }, { status: 403 });
    const store = await getStoreProfileForViewer(userId, activeStore.id);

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

    const updated = await saveOwnerStoreProfile(store.id, updateData);

    return NextResponse.json({ store: updated }, { status: 200 });
  } catch (error) {
    log.error({ err: error }, 'Store profile update failed');
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
