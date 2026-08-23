import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const order = await prisma.contributionOrder.findFirst({
    where: { contributionId: id, userId },
    orderBy: { createdAt: "desc" },
    select: { id: true, isPaid: true },
  });

  return NextResponse.json({ paid: Boolean(order?.isPaid), orderId: order?.id || null });
}
