import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import prisma from "@/lib/prisma";
import imagekit from "@/configs/imageKit";
import { uploadPdfToR2, deleteR2Object, isR2FileId, parseR2FileId } from "@/lib/r2.js";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { sanitizeErrorMessage } from "@/lib/sanitize";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/admin/education" });

const MAX_FILE_SIZE = 25 * 1024 * 1024;
const MAX_FORM_FIELDS = 10;
const ALLOWED_CONTENT_TYPES = new Set(["application/pdf"]);

export const dynamic = "force-dynamic";

async function deleteOldFile(fileId) {
  if (!fileId) return;

  if (isR2FileId(fileId)) {
    const key = parseR2FileId(fileId);
    await deleteR2Object(key);
    log.info({ fileId: key }, "Deleted old education PDF from R2");
    return;
  }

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

    const contentType = request.headers.get("content-type") || "";
    const ip = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "global";
    const limit = await checkRateLimit(`admin-education:${ip}`, 20, 60_000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    let type = null;
    let id = null;
    let pdfUrl = null;
    let pdfFileId = null;
    let fileSize = null;
    let uploadedFile = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      if (Array.from(formData.keys()).length > MAX_FORM_FIELDS) {
        return NextResponse.json({ error: "Too many form fields" }, { status: 400 });
      }

      type = String(formData.get("type") || "unit").trim();
      id = String(formData.get("id") || formData.get("unitId") || formData.get("documentId") || "").trim();
      pdfUrl = String(formData.get("pdfUrl") || "").trim();
      pdfFileId = String(formData.get("pdfFileId") || "").trim() || null;
      fileSize = formData.get("fileSize") || null;
      uploadedFile = formData.get("unitPdf") || formData.get("documentPdf") || formData.get("file") || null;

      if (uploadedFile instanceof File) {
        const fileName = uploadedFile.name || "education.pdf";
        const fileType = uploadedFile.type || "application/octet-stream";
        if (!ALLOWED_CONTENT_TYPES.has(fileType)) {
          return NextResponse.json({ error: "Only PDF files are allowed" }, { status: 400 });
        }
        if ((uploadedFile.size || 0) > MAX_FILE_SIZE) {
          return NextResponse.json({ error: "File too large" }, { status: 413 });
        }

        const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
        const key = `education/${id || "education"}-${Date.now()}-${sanitizedFileName}`;
        const buffer = Buffer.from(await uploadedFile.arrayBuffer());

        pdfUrl = await uploadPdfToR2(buffer, key);
        pdfFileId = `r2:${key}`;
      }
    } else {
      const body = await request.json();
      type = body?.type;
      id = body?.id;
      pdfUrl = body?.pdfUrl;
      pdfFileId = body?.pdfFileId;
      fileSize = body?.fileSize;
    }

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
      const hasCourseUnitModel = typeof prisma?.courseUnit?.findUnique === "function";
      if (!hasCourseUnitModel) {
        return NextResponse.json({ error: "Course unit model not available" }, { status: 500 });
      }

      const existing = await prisma.courseUnit.findUnique({
        where: { id },
        select: { pdfFileId: true },
      });

      if (!existing) {
        return NextResponse.json({ error: "Course unit not found" }, { status: 404 });
      }

      if (existing.pdfFileId) {
        await deleteOldFile(existing.pdfFileId);
      }

      const data = { pdfUrl };
      if (pdfFileId) {
        data.pdfFileId = pdfFileId;
      }

      const unit = await prisma.courseUnit.update({
        where: { id },
        data,
      });

      log.info({ unitId: id, pdfFileId: pdfFileId || null }, "Course unit PDF updated");
      return NextResponse.json({ unit }, { status: 201 });
    }

    if (type === "document") {
      const hasInstitutionDocumentModel = typeof prisma?.institutionDocument?.findUnique === "function";
      if (!hasInstitutionDocumentModel) {
        return NextResponse.json({ error: "Institution document model not available" }, { status: 500 });
      }

      const existing = await prisma.institutionDocument.findUnique({
        where: { id },
        select: { pdfFileId: true },
      });

      if (!existing) {
        return NextResponse.json({ error: "Document not found" }, { status: 404 });
      }

      if (existing.pdfFileId) {
        await deleteOldFile(existing.pdfFileId);
      }

      const data = { pdfUrl };
      if (pdfFileId) {
        data.pdfFileId = pdfFileId;
      }

      const document = await prisma.institutionDocument.update({
        where: { id },
        data,
      });

      log.info({ documentId: id, pdfFileId: pdfFileId || null }, "Institution document PDF updated");
      return NextResponse.json({ document }, { status: 201 });
    }
  } catch (error) {
    log.error({ error: { message: error?.message, stack: error?.stack } }, "Education PDF update failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}
