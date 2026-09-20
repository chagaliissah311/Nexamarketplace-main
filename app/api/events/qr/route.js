import { NextResponse } from "next/server";
import { createEventQrCode } from "@/lib/eventQr";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const slug = new URL(request.url).searchParams.get("slug");
    if (!slug) return NextResponse.json({ error: "slug is required" }, { status: 400 });

    const qrDataUrl = await createEventQrCode(slug, new URL(request.url).origin);
    return NextResponse.json({ qrDataUrl, url: new URL(request.url).origin + `/events/${encodeURIComponent(slug)}` });
  } catch (error) {
    return NextResponse.json({ error: "Unable to generate event QR code" }, { status: 500 });
  }
}
