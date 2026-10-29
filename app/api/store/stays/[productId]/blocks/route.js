import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { listHostStayBlocks, mutateHostStayBlock } from "@/modules/stays/index.js";
import { getCurrentAccessibleStore } from "@/modules/stores";

export const dynamic = "force-dynamic";

async function owner(request) {
  const { userId } = await auth();
  if (!userId) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  if (request.method !== "GET") {
    const origin = request.headers.get("origin");
    if (!origin || origin !== new URL(request.url).origin) return { error: NextResponse.json({ error: "Origin check failed" }, { status: 403 }) };
  }
  const store = await getCurrentAccessibleStore(userId, request);
  if (!store) return { error: NextResponse.json({ error: "Store not found or access denied" }, { status: 403 }) };
  return { userId, storeId: store.id };
}

export async function GET(request, context) {
  const checked = await owner(request);
  if (checked.error) return checked.error;
  const { productId } = await context.params;
  try { return NextResponse.json(await listHostStayBlocks(checked.storeId, productId), { headers: { "Cache-Control": "no-store" } }); }
  catch (error) { return NextResponse.json({ error: error.message === "STAY_NOT_FOUND" ? "Stay not found" : "Could not load calendar" }, { status: error.message === "STAY_NOT_FOUND" ? 404 : 500 }); }
}

export async function POST(request, context) {
  const checked = await owner(request);
  if (checked.error) return checked.error;
  const { productId } = await context.params;
  try {
    const body = await request.json();
    const block = await mutateHostStayBlock(checked.storeId, productId, { ...body, action: "BLOCK" });
    return NextResponse.json({ block }, { status: 201 });
  } catch (error) {
    const statuses = { STAY_NOT_FOUND: 404, ACTIVE_BOOKING_OVERLAP: 409, BLOCK_OVERLAP: 409, DATES_UNAVAILABLE: 409 };
    return NextResponse.json({ error: error.message || "Could not block dates" }, { status: statuses[error.message] || 400 });
  }
}

export async function DELETE(request, context) {
  const checked = await owner(request);
  if (checked.error) return checked.error;
  const { productId } = await context.params;
  try {
    const body = await request.json();
    const result = await mutateHostStayBlock(checked.storeId, productId, { ...body, action: "UNBLOCK" });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    const status = error.message === "STAY_NOT_FOUND" ? 404 : error.message === "BLOCK_NOT_FOUND" ? 404 : 400;
    return NextResponse.json({ error: error.message || "Could not unblock dates" }, { status });
  }
}
