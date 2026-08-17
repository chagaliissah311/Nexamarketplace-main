import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createNotification } from "@/services/notification.service";
import { sanitizeText, sanitizeErrorMessage } from "@/lib/sanitize";
import prisma from "@/lib/prisma";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/notifications" });

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`notification:${userId}:${ip}`, 30, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } });
    }

    const body = await request.json();
    const { type, recipientId, data } = body;

    if (recipientId === userId) {
      return NextResponse.json({ error: "Cannot send notification to yourself" }, { status: 400 });
    }

    const recipient = await prisma.user.findUnique({
      where: { id: recipientId },
      select: { id: true },
    });

    if (!recipient) {
      return NextResponse.json({ error: "Recipient not found" }, { status: 404 });
    }

    const hasRelationship = await prisma.conversation.findFirst({
      where: {
        OR: [
          { buyerId: userId, vendorId: recipientId },
          { buyerId: recipientId, vendorId: userId },
        ],
      },
      select: { id: true },
    });

    const isAdmin = (process.env.ADMIN_EMAIL || "").toLowerCase() ===
      (await (await import("@clerk/nextjs/server")).auth()).sessionClaims?.email?.toLowerCase();

    if (!isAdmin && !hasRelationship) {
      return NextResponse.json({ error: "You can only notify users you have transacted with" }, { status: 403 });
    }

    const notification = await createNotification({
      userId: recipientId,
      type,
      title: data?.title || type,
      body: sanitizeText(data?.body || ""),
    });

    log.info({ actor: userId, recipientId, type }, "Notification created");
    return NextResponse.json({ notification }, { status: 201 });
  } catch (error) {
    if (error.message && error.message.includes("type must be one of")) return NextResponse.json({ error: "Invalid notification type" }, { status: 400 });
    log.error({ error: { message: error.message, stack: error.stack } }, "Notification POST error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
