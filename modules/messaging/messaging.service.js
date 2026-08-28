// Messaging application service. Consumers import through modules/messaging/index.js.
import prisma from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";

export async function ensureMessagingUser(userId, profile) {
  const existing = await prisma.user.findUnique({ where: { id: userId } });
  if (existing) return existing;
  return prisma.user.create({ data: { id: userId, email: profile.email, name: profile.name, image: profile.image, role: "BUYER" } });
}

export async function sendConversationMessage(userId, input) {
  const recipientId = input.vendorId || input.buyerId;
  let vendorId = input.vendorId;
  let buyerId = input.buyerId;
  if (!vendorId || !buyerId) {
    const recipient = await prisma.user.findUnique({ where: { id: recipientId }, include: { store: { select: { id: true } } } });
    if (!recipient) throw new Error("Recipient not found");
    vendorId = recipientId;
    buyerId = userId;
  }
  if (buyerId !== userId && vendorId !== userId) throw new Error("Forbidden");
  const [buyer, vendor] = await Promise.all([
    prisma.user.findUnique({ where: { id: buyerId }, select: { id: true } }),
    prisma.user.findUnique({ where: { id: vendorId }, include: { store: { select: { id: true } } } }),
  ]);
  if (!buyer) throw new Error("Buyer not found");
  if (!vendor || vendor.role !== "VENDOR") throw new Error("Vendor not found");
  return prisma.$transaction(async (tx) => {
    const existing = await tx.conversation.findFirst({ where: { buyerId, vendorId, ...(input.productId ? { productId: input.productId } : {}) } });
    const include = {
      buyer: { select: { id: true, name: true, image: true } },
      vendor: { select: { id: true, name: true, image: true } },
      store: { select: { id: true, name: true } },
    };
    const conversation = existing
      ? await tx.conversation.update({ where: { id: existing.id }, data: { updatedAt: new Date() }, include })
      : await tx.conversation.create({ data: { buyerId, vendorId, productId: input.productId || null, storeId: input.storeId || vendor.store?.id, subject: input.subject || null }, include });
    const message = await tx.message.create({ data: { conversationId: conversation.id, senderId: userId, body: sanitizeText(input.body) }, include: { sender: { select: { id: true, name: true, image: true } } } });
    if (!conversation.subject) await tx.conversation.update({ where: { id: conversation.id }, data: { subject: input.body.slice(0, 40) } });
    return { conversation, message };
  });
}

export async function findConversationsForUser(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, store: { select: { id: true, userId: true } } },
  });

  if (user?.role === "VENDOR") {
    return prisma.conversation.findMany({
      where: { vendorId: userId },
      include: {
        buyer: { select: { id: true, name: true, image: true, role: true } },
        store: { select: { id: true, name: true } },
        messages: { take: 1, orderBy: { createdAt: "desc" } },
      },
      orderBy: { updatedAt: "desc" },
    });
  }

  return prisma.conversation.findMany({
    where: { buyerId: userId },
    include: {
      vendor: { select: { id: true, name: true, image: true, role: true } },
      store: { select: { id: true, name: true } },
      messages: { take: 1, orderBy: { createdAt: "desc" } },
    },
    orderBy: { updatedAt: "desc" },
  });
}

export async function findConversationWithMessages(conversationId, userId, { page = 1, limit = 50 } = {}) {
  const resolvedLimit = Math.min(Math.max(limit, 10), 100);
  const skip = (page - 1) * resolvedLimit;

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: {
      buyer: { select: { id: true, name: true, image: true } },
      vendor: { select: { id: true, name: true, image: true } },
      store: { select: { id: true, name: true } },
      messages: {
        orderBy: { createdAt: "asc" },
        skip,
        take: resolvedLimit,
        include: { sender: { select: { id: true, name: true, image: true } } }
      },
      _count: {
        select: { messages: true }
      }
    },
  });

  if (!conversation) throw new Error("Conversation not found");
  if (conversation.buyerId !== userId && conversation.vendorId !== userId) throw new Error("Forbidden");

  await prisma.message.updateMany({
    where: { conversationId, senderId: { not: userId }, read: false },
    data: { read: true },
  }).catch(() => {});

  return {
    ...conversation,
    pagination: {
      page,
      limit: resolvedLimit,
      total: conversation._count.messages,
      hasMore: skip + resolvedLimit < conversation._count.messages
    },
    _count: undefined  // Remove the internal count from response
  };
}
