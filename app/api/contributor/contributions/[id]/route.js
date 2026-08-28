import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import {
  getContributionById,
  updateContributionStatus,
  flagContribution,
} from "@/modules/contributions/index.js";
import prisma from "@/lib/prisma";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/contributor/contributions/[id]" });

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const contribution = await getContributionById(id);

    if (!contribution) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const adminAuth = await auth();
    const isAdmin = adminAuth.sessionClaims?.email === process.env.ADMIN_EMAIL;
    if (contribution.contributorId !== userId && !isAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    return NextResponse.json({ contribution });
  } catch (error) {
    log.error({ err: error }, "Contribution detail fetch failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function PATCH(request, { params }) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();

    const contribution = await getContributionById(id);
    if (!contribution) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const isOwner = contribution.contributorId === userId;
    const adminAuth = await auth();
    const isAdmin = adminAuth.sessionClaims?.email === process.env.ADMIN_EMAIL;

    if (!isOwner && !isAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (isAdmin && body.status) {
      const updated = await updateContributionStatus(
        id,
        body.status,
        body.rejectionReason,
        userId
      );
      return NextResponse.json({ contribution: updated });
    }

    if (isOwner && body.title) {
      const updated = await prisma.contribution.update({
        where: { id },
        data: {
          title: body.title,
          description: body.description,
          price: body.price,
          isFree: body.isFree,
        },
      });
      return NextResponse.json({ contribution: updated });
    }

    return NextResponse.json({ error: "Invalid update" }, { status: 400 });
  } catch (error) {
    log.error({ err: error }, "Contribution update failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const contribution = await getContributionById(id);

    if (!contribution) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (contribution.contributorId !== userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await prisma.contribution.update({
      where: { id },
      data: { isArchived: true, status: "ARCHIVED" },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    log.error({ err: error }, "Contribution delete failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
