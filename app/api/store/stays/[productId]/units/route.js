import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { createHostRoomType } from "@/modules/stays/index.js";
import { getCurrentAccessibleStore } from "@/modules/stores";

export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const store = await getCurrentAccessibleStore(userId, request);
  if (!store) return NextResponse.json({ error: "Store not found or access denied" }, { status: 403 });
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) return NextResponse.json({ error: "Origin check failed" }, { status: 403 });
  try {
    const { productId } = await params;
    const unit = await createHostRoomType(store.id, productId, await request.json());
    return NextResponse.json({ unit }, { status: 201 });
  } catch (error) {
    const status = error.message === "STAY_NOT_FOUND" ? 404 : 400;
    return NextResponse.json({ error: error.message || "Could not create room type" }, { status });
  }
}
