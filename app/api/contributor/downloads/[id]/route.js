import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import prisma from "@/lib/prisma";
import logger from "@/lib/logger";
import { getPdfResponse } from "@/lib/pdfProxy";

const log = logger.child({ route: "/api/contributor/downloads/[id]" });

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const download = searchParams.get("download") === "1";

    const contribution = await prisma.contribution.findFirst({
      where: { id, status: "APPROVED", isArchived: false },
    });

    if (!contribution) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const paidOrder = !contribution.isFree
      ? await prisma.contributionOrder.findFirst({ where: { contributionId: id, userId, isPaid: true } })
      : null;
    if (!contribution.isFree && !paidOrder) {
      return NextResponse.json({ error: "Payment required" }, { status: 402 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`contrib-dl:${userId}:${ip}`, 30, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    if (!contribution.fileUrl) {
      return NextResponse.json({ error: "File not available" }, { status: 404 });
    }

    await prisma.contributionDownload.create({
      data: {
        contributionId: id,
        userId,
        amountPaid: paidOrder ? paidOrder.amount : 0,
        contributorEarning: paidOrder ? paidOrder.contributorEarning : 0,
        paymentMethod: paidOrder ? paidOrder.paymentMethod : "FREE",
        orderId: paidOrder?.id,
      },
    });

    await prisma.contribution.update({
      where: { id },
      data: { downloads: { increment: 1 } },
    });

    return getPdfResponse({
      url: contribution.fileUrl,
      requestUrl: request.url,
      filename: contribution.title || `material-${id}.pdf`,
      download,
    });
  } catch (error) {
    log.error({ err: error }, "Contribution download failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
