import { NextResponse } from "next/server";
import { getPdfResponse } from "@/lib/pdfProxy";

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const pdfUrl = searchParams.get("url");
  const filename = searchParams.get("filename") || "document.pdf";
  const download = searchParams.get("download") === "1";

  if (!pdfUrl) {
    return NextResponse.json({ error: "Missing PDF URL" }, { status: 400 });
  }

  return getPdfResponse({
    url: pdfUrl,
    requestUrl: request.url,
    filename,
    download,
  });
}
