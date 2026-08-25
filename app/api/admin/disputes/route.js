import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import prisma from "@/lib/prisma";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/admin/disputes" });
const CACHE_TTL = 15;

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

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

    log.info({ count: disputes.length }, "Admin disputes fetched");
    return NextResponse.json({ disputes }, { headers: { "Cache-Control": `private, max-age=${CACHE_TTL}` } });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Admin disputes error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`admin-disputes-update:${ip}`, 30, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const body = await request.json();
    const { disputeId, status, resolution } = body;

    if (!disputeId || !status) return NextResponse.json({ error: "disputeId and status are required" }, { status: 400 });

    const dispute = await prisma.dispute.findUnique({ where: { id: disputeId }, include: { order: true } });
    if (!dispute) return NextResponse.json({ error: "Dispute not found" }, { status: 404 });

    const isTerminal = ["RESOLVED_BUYER", "RESOLVED_VENDOR", "CANCELLED"].includes(String(status).toUpperCase());
    const updateData = { status };
    if (isTerminal) {
      updateData.resolvedAt = new Date();
    }
    if (resolution !== undefined) {
      updateData.resolution = resolution || null;
    }

    const updated = await prisma.dispute.update({ where: { id: disputeId }, data: updateData });
    log.info({ disputeId, newStatus: status, adminId: admin.userId, hasResolution: Boolean(resolution) }, "Admin dispute updated");
    return NextResponse.json({ dispute: updated });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Admin disputes PATCH error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
