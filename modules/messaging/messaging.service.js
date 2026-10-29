// Messaging application service.
// Consumers should import from modules/messaging/index.js.

import prisma from "@/lib/prisma";
import { decodeStoredText, sanitizeText } from "@/lib/sanitize";
import { findAccessibleStore } from "@/modules/stores";

/**
 * Normalize a message before returning it to the client.
 */
function normalizeMessage(message) {
  return {
    ...message,
    body: decodeStoredText(message.body),
  };
}

/**
 * Ensure a Prisma user exists for the authenticated user.
 *
 * IMPORTANT:
 * The role is only used when creating a new user.
 * Existing users are never downgraded from VENDOR to BUYER.
 */
export async function ensureMessagingUser(
  userId,
  profile,
  role = "BUYER"
) {
  if (!userId) {
    throw new Error("User ID is required");
  }

  const existing = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (existing) {
    return existing;
  }

  return prisma.user.create({
    data: {
      id: userId,
      email: profile?.email ?? null,
      name: profile?.name ?? null,
      image: profile?.image ?? null,
      role,
    },
  });
}

/**
 * Send a message in a buyer/vendor conversation.
 *
 * Supported cases:
 *
 * Buyer -> Vendor:
 * {
 *   vendorId,
 *   productId?,
 *   storeId?,
 *   subject?,
 *   body
 * }
 *
 * Vendor -> Buyer:
 * {
 *   buyerId,
 *   productId?,
 *   storeId?,
 *   subject?,
 *   body
 * }
 */
export async function sendConversationMessage(userId, input) {
  if (!userId) {
    throw new Error("User ID is required");
  }

  if (!input?.body || !String(input.body).trim()) {
    throw new Error("Message body is required");
  }

  const currentUser = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      role: true,
      store: {
        select: {
          id: true,
        },
      },
    },
  });

  if (!currentUser) {
    throw new Error("Authenticated user not found");
  }

  let buyerId;
  let vendorId;
  let delegatedStore = null;

  /*
   * Determine conversation participants.
   *
   * A store owner can also buy from another vendor. Use the requested
   * participants, rather than the account role, to determine direction.
   */
  if (input.buyerId && input.buyerId !== userId && input.vendorId !== userId) {
    if (currentUser.role !== "VENDOR") throw new Error("Forbidden");
    delegatedStore = input.storeId ? await findAccessibleStore(userId, input.storeId) : null;
    if (!delegatedStore || delegatedStore.userId !== input.vendorId) throw new Error("Forbidden");
    buyerId = input.buyerId;
    vendorId = delegatedStore.userId;
  } else if (input.buyerId && input.buyerId !== userId && input.vendorId === userId) {
    if (currentUser.role !== "VENDOR") throw new Error("Forbidden");
    buyerId = input.buyerId;
    vendorId = userId;
  } else {
    if (!input.vendorId) {
      throw new Error("Vendor ID is required");
    }

    buyerId = userId;
    vendorId = input.vendorId;
  }

  /*
   * Prevent messaging yourself.
   */
  if (buyerId === vendorId) {
    throw new Error("You cannot message yourself");
  }

  /*
   * Load both participants.
   */
  const [buyer, vendor] = await Promise.all([
    prisma.user.findUnique({
      where: { id: buyerId },
      select: {
        id: true,
        role: true,
      },
    }),

    prisma.user.findUnique({
      where: { id: vendorId },
      select: {
        id: true,
        role: true,
        name: true,
        image: true,
        store: {
          select: {
            id: true,
          },
        },
      },
    }),
  ]);

  if (!buyer) {
    throw new Error("Buyer not found");
  }

  if (!vendor) {
    throw new Error("Vendor user not found");
  }

  if (!["BUYER", "VENDOR"].includes(buyer.role)) {
    throw new Error("Selected buyer account is invalid");
  }

  if (vendor.role !== "VENDOR") {
    throw new Error("Selected vendor account is invalid");
  }

  /*
   * Always use the vendor's actual store.
   * This prevents a buyer from supplying an unrelated storeId.
   */
  const storeId = delegatedStore?.id ?? vendor.store?.id ?? null;

  /*
   * Find or create the conversation and message atomically.
   */
  return prisma.$transaction(async (tx) => {
    const existingConversation = await tx.conversation.findFirst({
      where: {
        buyerId,
        vendorId,
        storeId,
        ...(input.productId
          ? { productId: input.productId }
          : {}),
      },
    });

    if (delegatedStore && !existingConversation) throw new Error("Forbidden");

    const conversationInclude = {
      buyer: {
        select: {
          id: true,
          name: true,
          image: true,
        },
      },

      vendor: {
        select: {
          id: true,
          name: true,
          image: true,
        },
      },

      store: {
        select: {
          id: true,
          name: true,
        },
      },
    };

    let conversation;

    if (existingConversation) {
      conversation = await tx.conversation.update({
        where: {
          id: existingConversation.id,
        },
        data: {
          updatedAt: new Date(),
        },
        include: conversationInclude,
      });
    } else {
      conversation = await tx.conversation.create({
        data: {
          buyerId,
          vendorId,
          productId: input.productId ?? null,
          storeId,
          subject: input.subject
            ? sanitizeText(input.subject)
            : null,
        },
        include: conversationInclude,
      });
    }

    const message = await tx.message.create({
      data: {
        conversationId: conversation.id,
        senderId: userId,
        body: sanitizeText(input.body),
      },

      include: {
        sender: {
          select: {
            id: true,
            name: true,
            image: true,
          },
        },
      },
    });

    /*
     * Use the first message as the conversation subject
     * when no subject was supplied.
     */
    if (!conversation.subject) {
      await tx.conversation.update({
        where: {
          id: conversation.id,
        },
        data: {
          subject: sanitizeText(input.body).slice(0, 40),
        },
      });

      conversation.subject = sanitizeText(input.body).slice(0, 40);
    }

    return {
      conversation,
      message: normalizeMessage(message),
    };
  });
}

/**
 * Get all conversations belonging to the authenticated user.
 */
export async function findConversationsForUser(
  userId,
  { page = 1, limit = 25, withPagination = false, storeId } = {}
) {
  if (!userId) {
    throw new Error("User ID is required");
  }

  const currentPage = Math.max(Number(page) || 1, 1);
  const resolvedLimit = Math.min(Math.max(Number(limit) || 25, 1), 100);
  const conversations = await prisma.conversation.findMany({
    where: {
      OR: [
        { buyerId: userId },
        storeId ? { storeId } : { vendorId: userId },
      ],
    },

    select: {
      id: true,
      buyerId: true,
      vendorId: true,
      productId: true,
      storeId: true,
      subject: true,
      createdAt: true,
      updatedAt: true,
      buyer: {
        select: {
          id: true,
          name: true,
          image: true,
          role: true,
        },
      },

      vendor: {
        select: {
          id: true,
          name: true,
          image: true,
          role: true,
        },
      },

      store: {
        select: {
          id: true,
          name: true,
        },
      },

      messages: {
        take: 1,
        orderBy: {
          createdAt: "desc",
        },
        select: {
          id: true,
          conversationId: true,
          senderId: true,
          body: true,
          attachmentUrl: true,
          read: true,
          createdAt: true,
          sender: {
            select: {
              id: true,
              name: true,
              image: true,
            },
          },
        },
      },
    },

    orderBy: {
      updatedAt: "desc",
    },
    skip: (currentPage - 1) * resolvedLimit,
    take: resolvedLimit + 1,
  });

  const hasMore = conversations.length > resolvedLimit;
  const pageRows = hasMore ? conversations.slice(0, resolvedLimit) : conversations;
  const normalized = pageRows.map((conversation) => ({
    ...conversation,

    messages: conversation.messages.map(normalizeMessage),
  }));

  if (!withPagination) return normalized;

  return {
    conversations: normalized,
    pagination: { page: currentPage, limit: resolvedLimit, hasMore },
  };
}

/**
 * Get one conversation and its messages.
 */
export async function findConversationWithMessages(
  conversationId,
  userId,
  { page = 1, limit = 50, storeId } = {}
) {
  if (!conversationId) {
    throw new Error("Conversation ID is required");
  }

  if (!userId) {
    throw new Error("User ID is required");
  }

  const currentPage = Math.max(Number(page) || 1, 1);

  const resolvedLimit = Math.min(
    Math.max(Number(limit) || 50, 10),
    100
  );

  const skip = (currentPage - 1) * resolvedLimit;

  const conversation = await prisma.conversation.findUnique({
    where: {
      id: conversationId,
    },

    include: {
      buyer: {
        select: {
          id: true,
          name: true,
          image: true,
        },
      },

      vendor: {
        select: {
          id: true,
          name: true,
          image: true,
        },
      },

      store: {
        select: {
          id: true,
          name: true,
        },
      },

      messages: {
        orderBy: {
          createdAt: "desc",
        },

        skip,
        take: resolvedLimit,

        include: {
          sender: {
            select: {
              id: true,
              name: true,
              image: true,
            },
          },
        },
      },

      _count: {
        select: {
          messages: true,
        },
      },
    },
  });

  if (!conversation) {
    throw new Error("Conversation not found");
  }

  /*
   * Only conversation participants can access the conversation.
   */
  const isSeller = storeId ? conversation.storeId === storeId : conversation.vendorId === userId;
  if (conversation.buyerId !== userId && !isSeller) {
    throw new Error("Forbidden");
  }

  /*
   * Mark messages from the other participant as read.
   */
  await prisma.message
    .updateMany({
      where: {
        conversationId,
        senderId: {
          not: userId,
        },
        read: false,
      },

      data: {
        read: true,
      },
    })
    .catch(() => {
      // Reading a conversation should not fail just because
      // updating read status failed.
    });

  const total = conversation._count.messages;

  return {
    ...conversation,

    messages: conversation.messages
      .reverse()
      .map(normalizeMessage),

    pagination: {
      page: currentPage,
      limit: resolvedLimit,
      total,
      hasMore: skip + resolvedLimit < total,
    },

    _count: undefined,
  };
}
