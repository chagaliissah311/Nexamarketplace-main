import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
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

  const url = String(pdfUrl);
  const safeFilename = sanitizeFilename(filename);
  const params = new URLSearchParams({ url });
  if (safeFilename) params.set("filename", safeFilename);
  if (download) params.set("download", "1");
  params.set("sig", signPdfProxyRequest(url, safeFilename, download));

  return `/api/files/pdf?${params.toString()}`;
};

function getPdfProxySecret() {
  return process.env.PDF_PROXY_SECRET || process.env.CLERK_SECRET_KEY || "";
}

function signPdfProxyRequest(url, filename, download) {
  const secret = getPdfProxySecret();
  if (!secret) return "";
  return createHmac("sha256", secret)
    .update(`${url}\n${filename}\n${download ? "1" : "0"}`)
    .digest("hex");
}

export function isValidPdfProxyRequest(url, filename, download, signature) {
  if (!url || !signature) return false;
  const expected = signPdfProxyRequest(String(url), sanitizeFilename(filename), download);
  if (!expected || expected.length !== signature.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}

export async function getPdfResponse({ url, requestUrl, filename, download = false }) {
  if (!url) return null;

  const rawUrl = String(url).trim();
  if (!rawUrl) return null;

  const key = r2UrlToKey(rawUrl);
  if (key) {
    try {
      const object = await downloadPdfFromR2(key);
      const headers = new Headers();
      // Ensure we have a Buffer/Uint8Array for binary-safe transfer
      const buf = Buffer.isBuffer(object.body) ? object.body : Buffer.from(object.body || []);
      headers.set("Content-Type", "application/pdf");
      headers.set("Content-Length", String(object.contentLength || buf.length));
      headers.set("Cache-Control", "private, max-age=0, no-store");
      headers.set("X-Content-Type-Options", "nosniff");
      headers.set(
        "Content-Disposition",
        `${download ? "attachment" : "inline"}; filename="${sanitizeFilename(filename || "document.pdf")}"`
      );
      return new NextResponse(buf, { status: 200, headers });
    } catch (error) {
      log.error({ err: error, key }, "Failed to proxy PDF from R2");
      return NextResponse.json({ error: "Unable to load PDF" }, { status: 502 });
    }
  }

  try {
    const targetUrl = /^https?:\/\//i.test(rawUrl)
      ? rawUrl
      : new URL(rawUrl, requestUrl).toString();
    const response = await fetch(targetUrl, { cache: "no-store" });
    if (!response.ok) {
      return NextResponse.json({ error: "Unable to load PDF" }, { status: 502 });
    }
    const body = await response.arrayBuffer();
    const headers = new Headers();
    headers.set("Content-Type", response.headers.get("content-type") || "application/pdf");
    headers.set("Content-Length", String(body.byteLength));
    headers.set("Cache-Control", "private, max-age=0, no-store");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set(
      "Content-Disposition",
      `${download ? "attachment" : "inline"}; filename="${sanitizeFilename(filename || "document.pdf")}"`
    );
    return new NextResponse(body, { status: 200, headers });
  } catch (error) {
    return NextResponse.json({ error: "Invalid PDF URL" }, { status: 400 });
  }
}
