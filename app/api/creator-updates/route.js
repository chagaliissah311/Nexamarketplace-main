import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const creatorId = searchParams.get("creatorId") || "";

    const updates = await prisma.creatorUpdate.findMany({
      where: creatorId ? { creatorId } : {},
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
    });

    return NextResponse.json({ updates });
  } catch (error) {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const creatorId = body?.creatorId?.toString();
    const title = body?.title?.toString().trim();
    const bodyText = body?.body?.toString().trim();

    if (!creatorId || !title || !bodyText) {
      return NextResponse.json({ error: "Creator, title, and body are required" }, { status: 400 });
    }

    const application = await prisma.creatorApplication.findUnique({
      where: { id: creatorId },
      select: { userId: true, status: true },
    });
    if (!application || application.status !== "approved") {
      return NextResponse.json({ error: "Creator not found" }, { status: 404 });
    }

    if (application.userId !== userId) {
      const adminResult = await requireAdmin(request);
      if (!adminResult.authorized) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const update = await prisma.creatorUpdate.create({
      data: {
        creatorId,
        title,
        body: bodyText,
        isPinned: Boolean(body?.isPinned),
      },
    });

    return NextResponse.json({ update });
  } catch (error) {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
