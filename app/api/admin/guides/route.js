import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { listGuidesForAdmin, saveGuide } from "@/modules/content";
import imagekit from "@/configs/imageKit";
import { uploadPdfToR2 } from "@/lib/r2.js";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/admin/guides" });

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`admin-guides:${ip}`, 30, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } });
    }

    const contentType = request.headers.get("content-type") || "";
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json({ error: "Content type must be multipart/form-data" }, { status: 400 });
    }

    const formData = await request.formData();
    const slug = String(formData.get("slug") || "").trim();
    const title = String(formData.get("title") || "").trim();
    const content = String(formData.get("content") || "").trim();
    const file = formData.get("guidePdf");

    if (!slug) {
      return NextResponse.json({ error: "Guide slug is required" }, { status: 400 });
    }

    let url = null;
    if (file instanceof File) {
      const fileName = file.name || `${slug}-${Date.now()}.pdf`;
      const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
      const key = `guides/${slug}-${Date.now()}-${sanitizedFileName}`;
      const buffer = Buffer.from(await file.arrayBuffer());
      url = await uploadPdfToR2(buffer, key);
    }

    const guide = await saveGuide({ slug, title, content, url, authorId: admin.userId });

    log.info({ guideId: guide.id, slug }, "Guide PDF uploaded or updated");
    return NextResponse.json({ guide }, { status: 201 });
  } catch (error) {
    log.error({ error: { message: error?.message, stack: error?.stack } }, "Admin guide upload failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}

export async function GET(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const guides = await listGuidesForAdmin();

    return NextResponse.json({ guides }, { status: 200 });
  } catch (error) {
    log.error({ error: { message: error?.message, stack: error?.stack } }, "Admin guide list failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}
