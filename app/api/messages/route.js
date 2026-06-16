import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { sanitizeText } from "@/lib/sanitize";
import { checkRateLimit } from "@/lib/ratelimit";

const MESSAGE_LIMIT = 50;

export async function GET(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, store: { select: { id: true, userId: true } } },
    });

    let conversations;
    if (user?.role === "VENDOR" && user.store) {
      conversations = await prisma.conversation.findMany({
        where: { vendorId: userId },
        include: {
          buyer: { select: { id: true, name: true, image: true, role: true } },
          store: { select: { id: true, name: true } },
          messages: { take: 1, orderBy: { createdAt: "desc" } },
        },
        orderBy: { updatedAt: "desc" },
      });
    } else {
      conversations = await prisma.conversation.findMany({
        where: { buyerId: userId },
        include: {
          vendor: { select: { id: true, name: true, image: true, role: true } },
          store: { select: { id: true, name: true } },
          messages: { take: 1, orderBy: { createdAt: "desc" } },
        },
        orderBy: { updatedAt: "desc" },
      });
    }

    return NextResponse.json({ conversations }, { status: 200 });
  } catch (error) {
    console.error("Conversations fetch error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = checkRateLimit(`message:${ip}`, 30, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const body = await request.json();
    const { vendorId, buyerId, productId, subject, body: messageBody, storeId } = body;

    if (!messageBody || !messageBody.trim()) {
      return NextResponse.json({ error: "Message body is required" }, { status: 400 });
    }

    if (!vendorId && !buyerId) {
      return NextResponse.json({ error: "vendorId or buyerId is required" }, { status: 400 });
    }

    const senderIsBuyer = !!buyerId && userId !== buyerId;
    const recipientId = vendorId || buyerId;

    let targetVendorId = vendorId;
    let targetBuyerId = buyerId;

    if (!targetVendorId || !targetBuyerId) {
      const recipient = await prisma.user.findUnique({
        where: { id: recipientId },
        include: { store: { select: { id: true } } },
      });
      if (!recipient) {
        return NextResponse.json({ error: "Recipient not found" }, { status: 404 });
      }
      if (senderIsBuyer) {
        targetVendorId = recipientId;
        targetBuyerId = userId;
      } else {
        targetVendorId = recipientId;
        targetBuyerId = userId;
      }
    }

    const vendor = await prisma.user.findUnique({
      where: { id: targetVendorId },
      include: { store: { select: { id: true } } },
    });

    if (!vendor || vendor.role !== "VENDOR") {
      return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
    }

    let storeIdFinal = storeId || vendor.store?.id;
    if (!storeIdFinal && vendor.store) {
      storeIdFinal = vendor.store.id;
    }

    const conversation = await prisma.conversation.findFirst({
      where: {
        buyerId: targetBuyerId,
        vendorId: targetVendorId,
        ...(productId ? { productId } : {}),
      },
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
        data: {
          buyerId: userId,
          vendorId: targetVendorId,
          productId: productId || null,
          storeId: storeIdFinal,
          subject: subject || null,
        },
        include: {
          buyer: { select: { id: true, name: true, image: true } },
          vendor: { select: { id: true, name: true, image: true } },
          store: { select: { id: true, name: true } },
        },
      });
    }

    const message = await prisma.message.create({
      data: {
        conversationId: finalConversation.id,
        senderId: userId,
        body: sanitizeText(messageBody),
      },
      include: {
        sender: { select: { id: true, name: true, image: true } },
      },
    });

    await prisma.conversation.update({
      where: { id: finalConversation.id },
      data: { subject: finalConversation.subject || messageBody.slice(0, 40) },
    });

    return NextResponse.json({ conversation: finalConversation, message }, { status: 201 });
  } catch (error) {
    console.error("Message send error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
