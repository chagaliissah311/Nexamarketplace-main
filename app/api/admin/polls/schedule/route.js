import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason }, { status: 401 });
  }

  try {
    const now = new Date();

    const updatedOpen = await prisma.poll.updateMany({
      where: { status: "DRAFT", startsAt: { lte: now }, isActive: true, isArchived: false },
      data: { status: "OPEN" },
    });

    const updatedClosed = await prisma.poll.updateMany({
      where: { status: "OPEN", endsAt: { lte: now }, isActive: true, isArchived: false },
      data: { status: "CLOSED" },
    });

    return NextResponse.json({ success: true, opened: updatedOpen.count, closed: updatedClosed.count });
  } catch (error) {
    return NextResponse.json({ success: false, error: "Failed to update poll schedules" }, { status: 500 });
  }
}
