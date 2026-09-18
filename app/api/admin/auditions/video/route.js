import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { isR2FileId, parseR2FileId, signR2FileDownload } from "@/lib/r2.js";

export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: admin.userId ? 403 : 401 });

  const fileId = new URL(request.url).searchParams.get("fileId");
  if (!isR2FileId(fileId)) return NextResponse.json({ error: "Invalid audition video reference." }, { status: 400 });

  try {
    const url = await signR2FileDownload(parseR2FileId(fileId));
    return NextResponse.redirect(url);
  } catch (error) {
    return NextResponse.json({ error: error.message || "Unable to open audition video." }, { status: 500 });
  }
}