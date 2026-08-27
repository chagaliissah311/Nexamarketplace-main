import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";
import imagekit from "@/configs/imageKit";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: 401 });

  const { id } = await params;
  const verification = await prisma.verificationProfile.findUnique({
    where: { id },
    select: { metadata: true },
  });
  const filePath = String(verification?.metadata?.documentFilePath || "");

  if (!filePath.startsWith("/verification-documents/")) {
    return NextResponse.json({ error: "Private document is unavailable; ask the applicant to resubmit it" }, { status: 404 });
  }

  const signedUrl = imagekit.url({ path: filePath, signed: true, expireSeconds: 300 });
  return NextResponse.redirect(signedUrl, {
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
      "Referrer-Policy": "no-referrer",
    },
  });
}
