import { NextResponse } from "next/server";
import { downloadPdfFromR2, r2UrlToKey } from "@/lib/r2.js";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/files/pdf" });

const sanitizeFilename = (value) => {
  const base = String(value || "document.pdf").trim();
  const safe = base.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/-+/g, "-");
  return safe || "document.pdf";
};

export const buildPdfProxyUrl = (pdfUrl, filename, download = false) => {
  if (!pdfUrl) return null;

  const params = new URLSearchParams({ url: String(pdfUrl) });
  if (filename) params.set("filename", sanitizeFilename(filename));
  if (download) params.set("download", "1");

  return `/api/files/pdf?${params.toString()}`;
};

export async function getPdfResponse({ url, requestUrl, filename, download = false }) {
  if (!url) return null;

  const rawUrl = String(url).trim();
  if (!rawUrl) return null;

  const key = r2UrlToKey(rawUrl);
  if (key) {
    try {
      const object = await downloadPdfFromR2(key);
      const headers = new Headers();
      headers.set("Content-Type", "application/pdf");
      headers.set("Content-Length", String(object.contentLength || object.body.byteLength));
      headers.set("Cache-Control", "private, max-age=0, no-store");
      headers.set("X-Content-Type-Options", "nosniff");
      headers.set(
        "Content-Disposition",
        `${download ? "attachment" : "inline"}; filename="${sanitizeFilename(filename || "document.pdf")}"`
      );
      return new NextResponse(object.body, { status: 200, headers });
    } catch (error) {
      log.error({ err: error, key }, "Failed to proxy PDF from R2");
      return NextResponse.json({ error: "Unable to load PDF" }, { status: 502 });
    }
  }

  try {
    const targetUrl = /^https?:\/\//i.test(rawUrl)
      ? rawUrl
      : new URL(rawUrl, requestUrl).toString();
    return NextResponse.redirect(targetUrl);
  } catch (error) {
    return NextResponse.json({ error: "Invalid PDF URL" }, { status: 400 });
  }
}
