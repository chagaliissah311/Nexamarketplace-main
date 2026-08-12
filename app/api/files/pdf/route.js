import { NextResponse } from "next/server";
import { getPdfResponse, isValidPdfProxyRequest } from "@/lib/pdfProxy";

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const pdfUrl = searchParams.get("url");
  const filename = searchParams.get("filename") || "document.pdf";
  const download = searchParams.get("download") === "1";
  const signature = searchParams.get("sig") || "";

  if (!pdfUrl) {
    return NextResponse.json({ error: "Missing PDF URL" }, { status: 400 });
  }

  if (!isValidPdfProxyRequest(pdfUrl, filename, download, signature)) {
    return NextResponse.json({ error: "Invalid or expired PDF request" }, { status: 403 });
  }

  return getPdfResponse({
    url: pdfUrl,
    requestUrl: request.url,
    filename,
    download,
  });
}
