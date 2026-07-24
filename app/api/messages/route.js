import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import prisma from "@/lib/prisma";
import { findConversationsForUser, findConversationWithMessages } from "@/services/conversation.service";
import { sanitizeText } from "@/lib/sanitize";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/messages" });
const CACHE_TTL = 10;

export const dynamic = "force-dynamic";

async function ensureAuthenticatedUser(userId) {
  const existing = await prisma.user.findUnique({ where: { id: userId } });
  if (existing) return existing;

  const clerkUser = await currentUser();
  const email = clerkUser?.primaryEmailAddress?.emailAddress || `${userId}@clerk.local`;
  const name = clerkUser?.fullName || clerkUser?.username || "Clerk User";
  const image = clerkUser?.imageUrl || "";

  return prisma.user.create({
    data: {
      id: userId,
      email,
      name,
      image,
      role: "BUYER",
    },
  });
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

    await ensureAuthenticatedUser(userId);

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`messages:${userId}:${ip}`, 60, 60000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests", retryAfter: limit.resetAt }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } });
    }

    const conversations = await findConversationsForUser(userId);
    log.info({ userId, count: conversations.length }, "Conversations fetched");
    return NextResponse.json({ conversations }, { headers: { "Cache-Control": `private, max-age=${CACHE_TTL}` } });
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

    await ensureAuthenticatedUser(userId);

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
    const { vendorId, buyerId, productId, subject, body: messageBody, storeId } = body;

    if (!messageBody || !messageBody.trim()) {
      return NextResponse.json({ error: "Message body is required" }, { status: 400 });
    }
    if (!vendorId && !buyerId) return NextResponse.json({ error: "vendorId or buyerId is required" }, { status: 400 });

    const recipientId = vendorId || buyerId;
    let targetVendorId = vendorId;
    let targetBuyerId = buyerId;

    if (!targetVendorId || !targetBuyerId) {
      const recipient = await prisma.user.findUnique({
        where: { id: recipientId },
        include: { store: { select: { id: true } } },
      });
      if (!recipient) return NextResponse.json({ error: "Recipient not found" }, { status: 404 });
      targetVendorId = recipientId;
      targetBuyerId = userId;
    }

    if (targetBuyerId !== userId && targetVendorId !== userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const buyer = await prisma.user.findUnique({ where: { id: targetBuyerId } });
    if (!buyer) return NextResponse.json({ error: "Buyer not found" }, { status: 404 });

    const vendor = await prisma.user.findUnique({ where: { id: targetVendorId }, include: { store: { select: { id: true } } } });
    if (!vendor || vendor.role !== "VENDOR") return NextResponse.json({ error: "Vendor not found" }, { status: 404 });

    let storeIdFinal = storeId || vendor.store?.id;

    const conversation = await prisma.conversation.findFirst({
      where: { buyerId: targetBuyerId, vendorId: targetVendorId, ...(productId ? { productId } : {}) },
    });

    let finalConversation;
    if (conversation) {
      finalConversation = await prisma.conversation.update({
        where: { id: conversation.id },
        data: { updatedAt: new Date() },
        include: {
          buyer: { select: { id: true, name: true, image: true } },
          vendor: { select: { id: true, name: true, image: true } },
          store: { select: { id: true, name: true } },
        },
      });
    } else {
      finalConversation = await prisma.conversation.create({
        data: { buyerId: targetBuyerId, vendorId: targetVendorId, productId: productId || null, storeId: storeIdFinal, subject: subject || null },
        include: {
          buyer: { select: { id: true, name: true, image: true } },
          vendor: { select: { id: true, name: true, image: true } },
          store: { select: { id: true, name: true } },
        },
      });
    }

    const message = await prisma.message.create({
      data: { conversationId: finalConversation.id, senderId: userId, body: sanitizeText(messageBody) },
      include: { sender: { select: { id: true, name: true, image: true } } },
    });

    await prisma.conversation.update({ where: { id: finalConversation.id }, data: { subject: finalConversation.subject || messageBody.slice(0, 40) } });

    log.info({ userId, conversationId: finalConversation.id }, "Message sent");
    return NextResponse.json({ conversation: finalConversation, message }, { status: 201 });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Message POST error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
