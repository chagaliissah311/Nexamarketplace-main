import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";

export async function GET() {
  try {
    const disputes = await prisma.dispute.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        order: {
          include: {
            user: { select: { id: true, name: true, email: true } },
            store: { select: { id: true, name: true } },
          },
        },
      },
    });

    return NextResponse.json({ disputes });
  } catch (error) {
    console.error("Admin disputes fetch error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { disputeId, status } = body;

    if (!disputeId || !status) {
      return NextResponse.json({ error: "disputeId and status are required" }, { status: 400 });
    }

    const dispute = await prisma.dispute.findUnique({
      where: { id: disputeId },
      include: { order: true },
    });

    if (!dispute) {
      return NextResponse.json({ error: "Dispute not found" }, { status: 404 });
    }

    const updated = await prisma.dispute.update({
      where: { id: disputeId },
      data: { status },
    });

    return NextResponse.json({ dispute: updated });
  } catch (error) {
    console.error("Dispute update error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
