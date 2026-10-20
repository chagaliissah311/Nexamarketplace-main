import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getHostStay, updateHostStay } from "@/modules/stays/index.js";

export const dynamic = "force-dynamic";

export async function GET(_request, context) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { productId } = await context.params;
  try {
    const stay = await getHostStay(userId, productId);
    return stay ? NextResponse.json({ stay }, { headers: { "Cache-Control": "no-store" } }) : NextResponse.json({ error: "Stay not found" }, { status: 404 });
  } catch { return NextResponse.json({ error: "Could not load stay" }, { status: 500 }); }
}

export async function PATCH(request, context) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) return NextResponse.json({ error: "Origin check failed" }, { status: 403 });
  const { productId } = await context.params;
  try {
    const input = await request.json();
    const result = await updateHostStay(userId, productId, input);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    if (error.message === "STAY_NOT_FOUND") return NextResponse.json({ error: "Stay not found" }, { status: 404 });
    return NextResponse.json({ error: error.message || "Could not update stay" }, { status: 400 });
  }
}
