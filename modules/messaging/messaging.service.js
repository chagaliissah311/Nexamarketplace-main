// Messaging application service. Consumers import through modules/messaging/index.js.
import prisma from "@/lib/prisma";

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
