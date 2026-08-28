import { NextResponse } from "next/server";
import { findGuideBySlug } from "@/modules/content/index.js";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/guides/[slug]" });

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  try {
    const { slug } = await params
    const trimmed = String(slug || "").trim();
    if (!slug) {
      return NextResponse.json({ error: "Guide slug is required" }, { status: 400 });
    }

    const guide = await findGuideBySlug(slug);

    if (!guide) {
      return NextResponse.json({ error: "Guide not found" }, { status: 404 });
    }

    return NextResponse.json({ guide }, { status: 200 });
  } catch (error) {
    log.error({ error: { message: error?.message, stack: error?.stack } }, "Guide fetch failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}
