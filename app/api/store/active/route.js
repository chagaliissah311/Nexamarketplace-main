import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { findAccessibleStore, getCurrentAccessibleStore, listAccessibleStores } from "@/modules/stores";

export const dynamic = "force-dynamic";
const COOKIE_NAME = "vendor_active_store";

function storeOption(store, currentUserId) {
  return {
    id: store.id,
    name: store.name,
    storeType: store.storeType,
    isOwner: store.userId === currentUserId,
  };
}

function setActiveCookie(response, storeId) {
  response.cookies.set(COOKIE_NAME, storeId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return response;
}

export async function GET(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const stores = await listAccessibleStores(userId);
  let activeStore = await getCurrentAccessibleStore(userId, request);
  if (!activeStore && new URL(request.url).searchParams.has("storeId")) {
    return NextResponse.json({ error: "Store not found or access denied" }, { status: 403 });
  }
  activeStore ||= stores.find((store) => store.userId === userId) || stores[0] || null;
  if (!activeStore) {
    const response = NextResponse.json({ error: "No accessible store found" }, { status: 404 });
    response.cookies.set(COOKIE_NAME, "", { path: "/", maxAge: 0 });
    return response;
  }

  const response = NextResponse.json({
    stores: stores.map((store) => storeOption(store, userId)),
    activeStore: storeOption(activeStore, userId),
  }, { headers: { "Cache-Control": "private, no-store" } });
  return setActiveCookie(response, activeStore.id);
}

export async function POST(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  if (typeof body?.storeId !== "string" || !body.storeId.trim()) {
    return NextResponse.json({ error: "storeId is required" }, { status: 400 });
  }

  const store = await findAccessibleStore(userId, body.storeId);
  if (!store) return NextResponse.json({ error: "Store not found or access denied" }, { status: 403 });

  const stores = await listAccessibleStores(userId);
  const response = NextResponse.json({
    stores: stores.map((item) => storeOption(item, userId)),
    activeStore: storeOption(store, userId),
  }, { headers: { "Cache-Control": "private, no-store" } });
  return setActiveCookie(response, store.id);
}
