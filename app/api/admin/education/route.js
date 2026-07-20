import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import prisma from "@/lib/prisma";
import imagekit from "@/configs/imageKit";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/admin/education" });

const MAX_FILE_SIZE = 25 * 1024 * 1024;

async function deleteOldFile(fileId) {
  if (!fileId) return;
  try {
    await imagekit.deleteFile(fileId);
    log.info({ fileId }, "Deleted old education PDF from ImageKit");
  } catch (error) {
    log.warn({ err: error, fileId }, "Failed to delete old education PDF from ImageKit");
  }
}

export async function POST(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`admin-education:${ip}`, 30, 60_000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const body = await request.json();
    const { type, id, pdfUrl, pdfFileId, fileSize } = body;

    if (!type || !["unit", "document"].includes(type)) {
      return NextResponse.json({ error: "Invalid type. Must be 'unit' or 'document'." }, { status: 400 });
    }

    if (!id) {
      return NextResponse.json({ error: "ID is required" }, { status: 400 });
    }

    if (!pdfUrl || typeof pdfUrl !== "string") {
      return NextResponse.json({ error: "pdfUrl is required" }, { status: 400 });
    }

    if (fileSize && Number(fileSize) > MAX_FILE_SIZE) {
      const maxMB = MAX_FILE_SIZE / (1024 * 1024);
      return NextResponse.json({ error: `File size exceeds the maximum allowed size of ${maxMB}MB.` }, { status: 400 });
    }

    if (type === "unit") {
      const existing = await prisma.courseUnit.findUnique({
        where: { id },
        select: { pdfFileId: true },
      });

      if (!existing) {
        return NextResponse.json({ error: "Course unit not found" }, { status: 404 });
      }

      await deleteOldFile(existing.pdfFileId);

      const unit = await prisma.courseUnit.update({
        where: { id },
        data: { pdfUrl, pdfFileId: pdfFileId || null },
      });

      log.info({ unitId: id, pdfFileId: pdfFileId || null }, "Course unit PDF updated");
      return NextResponse.json({ unit }, { status: 200 });
    }

    if (type === "document") {
      const existing = await prisma.institutionDocument.findUnique({
        where: { id },
        select: { pdfFileId: true },
      });

      if (!existing) {
        return NextResponse.json({ error: "Document not found" }, { status: 404 });
      }

      await deleteOldFile(existing.pdfFileId);

      const document = await prisma.institutionDocument.update({
        where: { id },
        data: { pdfUrl, pdfFileId: pdfFileId || null },
      });

      log.info({ documentId: id, pdfFileId: pdfFileId || null }, "Institution document PDF updated");
      return NextResponse.json({ document }, { status: 200 });
    }
  } catch (error) {
    log.error({ error: { message: error?.message, stack: error?.stack } }, "Education PDF update failed");
    return NextResponse.json({ error: error?.message || "Internal Server Error" }, { status: 500 });
  }
}
