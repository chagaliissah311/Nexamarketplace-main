import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getPdfResponse } from "@/lib/pdfProxy";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  const { id } = await params;
  const { searchParams } = new URL(request.url);
  const unit = await prisma.courseUnit.findUnique({
    where: { id },
    select: { title: true, pdfUrl: true },
  });

  if (!unit?.pdfUrl) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  return getPdfResponse({
    url: unit.pdfUrl,
    requestUrl: request.url,
    filename: unit.title,
    download: searchParams.get("download") === "1",
  });
}
