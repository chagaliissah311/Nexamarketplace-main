import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import prisma from "@/lib/prisma";
import { r2UrlToKey, downloadPdfFromR2 } from "@/lib/r2";

export const dynamic = "force-dynamic";

const documentTypes = {
  idFront: "nationalIdFrontUrl",
  idBack: "nationalIdBackUrl",
  propertyPhoto: "propertyPhotoUrl",
  ownership: "ownershipDocumentUrl",
};

export async function GET(request, { params }) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: 401 });

  const { storeId } = await params;
  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type");
  const field = documentTypes[type];
  if (!field) return NextResponse.json({ error: "Invalid document type" }, { status: 400 });

  const verification = await prisma.landlordVerification.findUnique({ where: { storeId } });
  if (!verification?.[field]) return NextResponse.json({ error: "Document not found" }, { status: 404 });

  const sourceUrl = verification[field];
  const key = r2UrlToKey(sourceUrl);
  if (key) {
    const file = await downloadPdfFromR2(key);
    return new NextResponse(file.body, {
      headers: {
        "Content-Type": file.contentType,
        "Content-Length": String(file.contentLength),
        "Content-Disposition": `inline; filename="${type === "ownership" ? "ownership-document.pdf" : `${type}.file`}"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  const response = await fetch(sourceUrl, { cache: "no-store" });
  if (!response.ok) return NextResponse.json({ error: "Unable to load document" }, { status: 502 });
  const body = await response.arrayBuffer();
  return new NextResponse(body, {
    headers: {
      "Content-Type": response.headers.get("content-type") || "application/octet-stream",
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
    },
  });
}

export async function PATCH(request, { params }) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: 401 });

  const { storeId } = await params;
  const body = await request.json().catch(() => ({}));
  if (!["approved", "rejected", "pending"].includes(body.status)) {
    return NextResponse.json({ error: "Invalid verification status" }, { status: 400 });
  }

  const verification = await prisma.landlordVerification.update({
    where: { storeId },
    data: {
      status: body.status,
      reviewedAt: body.status === "pending" ? null : new Date(),
      reviewedBy: body.status === "pending" ? null : admin.userId,
      rejectionReason: body.status === "rejected" ? String(body.reason || "Documents rejected") : null,
    },
  });
  return NextResponse.json({ verification });
}
