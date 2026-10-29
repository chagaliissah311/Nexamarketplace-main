import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { findConversationWithMessages } from "@/modules/messaging/index.js";
import { getCurrentAccessibleStore } from "@/modules/stores";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/messages/[conversationId]" });
export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { conversationId } = await params;
    const activeStore = await getCurrentAccessibleStore(userId, request);
    
    // Get pagination parameters
    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.min(parseInt(searchParams.get('limit') || '50', 10), 100);

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limiter = await checkRateLimit(`message-thread:${userId}:${ip}`, 30, 60000);
    if (!limiter.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limiter.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests", retryAfter: limiter.resetAt }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } });
    }

    // Fetch conversation with paginated messages
    const conversation = await findConversationWithMessages(conversationId, userId, { page, limit, storeId: activeStore?.id });
    log.info({ userId, conversationId, messageCount: conversation.messages.length }, "Thread fetched");
    return NextResponse.json({ conversation }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    if (error.message === "Conversation not found") return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    if (error.message === "Forbidden") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    log.error({ error: { message: error.message, stack: error.stack } }, "Message thread GET error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
