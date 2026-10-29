import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { ensureMessagingUser, findConversationsForUser, sendConversationMessage } from "@/modules/messaging/index.js";
import { sendNotification } from "@/modules/notifications/index.js";
import { getCurrentAccessibleStore } from "@/modules/stores";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/messages" });
export const dynamic = "force-dynamic";

async function syncAuthenticatedUser(userId) {
  const clerkUser = await currentUser();
  const email = clerkUser?.primaryEmailAddress?.emailAddress || `${userId}@clerk.local`;
  const name = clerkUser?.fullName || clerkUser?.username || "Clerk User";
  const image = clerkUser?.imageUrl || "";
  return ensureMessagingUser(userId, { email, name, image });
}

export async function GET(request) {
  try {
    // Allow internal service calls for local testing using a service secret
    let userId;
    const serviceSecret = request.headers.get('x-service-secret');
    const forwardedUserId = request.headers.get('x-user-id');
    if (serviceSecret && process.env.INTERNAL_SERVICE_SECRET && serviceSecret === process.env.INTERNAL_SERVICE_SECRET) {
      userId = forwardedUserId;
    } else {
      const authRes = await auth();
      userId = authRes.userId;
    }
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await syncAuthenticatedUser(userId);

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`messages:${userId}:${ip}`, 60, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } });
    }

    const searchParams = new URL(request.url).searchParams;
    const activeStore = await getCurrentAccessibleStore(userId, request);
    const page = Math.max(Number(searchParams.get("page")) || 1, 1);
    const pageSize = Math.min(Math.max(Number(searchParams.get("limit")) || 25, 1), 100);
    const { conversations, pagination } = await findConversationsForUser(userId, {
      page,
      limit: pageSize,
      withPagination: true,
      storeId: activeStore?.id,
    });
    log.info({ userId, count: conversations.length }, "Conversations fetched");
    return NextResponse.json({
      conversations,
      pagination,
      activeStore: activeStore ? { id: activeStore.id, name: activeStore.name, storeType: activeStore.storeType } : null,
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Messages GET error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    log.info({ path: request.nextUrl?.pathname, method: request.method }, 'Messages POST received')
    // Allow internal service calls for local testing using a service secret
    let userId;
    const serviceSecret = request.headers.get('x-service-secret');
    const forwardedUserId = request.headers.get('x-user-id');
    if (serviceSecret && process.env.INTERNAL_SERVICE_SECRET && serviceSecret === process.env.INTERNAL_SERVICE_SECRET) {
      userId = forwardedUserId;
    } else {
      const authRes = await auth();
      userId = authRes.userId;
    }
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await syncAuthenticatedUser(userId);

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`message:${userId}:${ip}`, 30, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } });
    }

    let body
    try {
      body = await request.json();
      log.info({ userId, body: { vendorId: body.vendorId, buyerId: body.buyerId, productId: body.productId } }, 'Incoming message payload')
    } catch (e) {
      log.warn({ err: e }, 'Failed to parse JSON body for message POST')
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
    }
    const { vendorId, buyerId, productId, subject, body: messageBody } = body;

    if (!messageBody || !messageBody.trim()) {
      return NextResponse.json({ error: "Message body is required" }, { status: 400 });
    }
    if (!vendorId && !buyerId) return NextResponse.json({ error: "vendorId or buyerId is required" }, { status: 400 });

    const activeStore = await getCurrentAccessibleStore(userId, request);
    const { conversation, message } = await sendConversationMessage(userId, {
      vendorId,
      buyerId,
      productId,
      subject,
      body: messageBody,
      storeId: activeStore?.id,
    });

    const recipientId = conversation.buyerId === userId ? conversation.vendorId : conversation.buyerId;
    try {
      await sendNotification({
        userId: recipientId,
        type: "MESSAGE_RECEIVED",
        title: "New message",
        body: messageBody.trim().slice(0, 160),
      });
    } catch (notificationError) {
      log.warn({ conversationId: conversation.id, recipientId, err: notificationError }, "Message sent but notification delivery failed");
    }

    log.info({ userId, conversationId: conversation.id }, "Message sent");
    return NextResponse.json({ conversation, message }, { status: 201 });
  } catch (error) {
    if (["Recipient not found", "Buyer not found", "Vendor not found", "Vendor user not found", "Authenticated user not found"].includes(error.message)) return NextResponse.json({ error: error.message }, { status: 404 });
    if (["Buyer ID is required", "Vendor ID is required", "You cannot message yourself", "Selected buyer account is invalid", "Selected vendor account is invalid"].includes(error.message)) return NextResponse.json({ error: error.message }, { status: 400 });
    if (error.message === "Forbidden") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    log.error({ error: { message: error.message, stack: error.stack } }, "Message POST error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
