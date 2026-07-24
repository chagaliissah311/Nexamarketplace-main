import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { findConversationWithMessages } from "@/services/conversation.service";
import prisma from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/messages/[conversationId]" });
const CACHE_TTL = 5;

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { conversationId } = await params;

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`message-thread:${userId}:${ip}`, 30, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } });
    }

    const conversation = await findConversationWithMessages(conversationId, userId);
    log.info({ userId, conversationId }, "Thread fetched");
    return NextResponse.json({ conversation }, { headers: { "Cache-Control": `private, max-age=${CACHE_TTL}` } });
  } catch (error) {
    if (error.message === "Conversation not found") return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    if (error.message === "Forbidden") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    log.error({ error: { message: error.message, stack: error.stack } }, "Message thread GET error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
