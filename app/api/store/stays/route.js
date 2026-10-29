import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createHostStay, listHostStays } from "@/modules/stays/index.js";
import { getCurrentAccessibleStore } from "@/modules/stores";

export const dynamic = "force-dynamic";

function sameOrigin(request) {
  const origin = request.headers.get("origin");
  return Boolean(origin && origin === new URL(request.url).origin);
}

export async function GET(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const store = await getCurrentAccessibleStore(userId, request);
  if (!store) return NextResponse.json({ error: "Store not found or access denied" }, { status: 403 });
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "global";
  const limit = await checkRateLimit(`host-stays:${userId}:${ip}`, 60, 60_000);
  if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  try { return NextResponse.json({ stays: await listHostStays(store.id) }, { headers: { "Cache-Control": "no-store" } }); }
  catch { return NextResponse.json({ error: "Could not load stays" }, { status: 500 }); }
}

export async function POST(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const store = await getCurrentAccessibleStore(userId, request);
  if (!store) return NextResponse.json({ error: "Store not found or access denied" }, { status: 403 });
  if (!sameOrigin(request)) return NextResponse.json({ error: "Origin check failed" }, { status: 403 });
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "global";
  const limit = await checkRateLimit(`host-stay-create:${userId}:${ip}`, 10, 60_000);
  if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  try {
    const payload = await request.json();
    const stay = await createHostStay(store.id, payload);
    return NextResponse.json({ stay }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error.message === "HOST_STORE_NOT_FOUND") return NextResponse.json({ error: "Create a host store before listing a stay" }, { status: 403 });
    return NextResponse.json({ error: error.message || "Could not create stay listing" }, { status: 400 });
  }
}
