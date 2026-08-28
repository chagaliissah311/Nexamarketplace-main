// Order query service. Consumers import through modules/orders/index.js.
import prisma from "@/lib/prisma";

export async function findOrdersForUser(userId, { cursor, take = 20 } = {}) {
  const resolvedTake = Math.min(Math.max(take, 1), 100);
  const rows = await prisma.order.findMany({
    where: { userId },
    take: resolvedTake + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    orderBy: { createdAt: "desc" },
    include: {
      orderItems: { include: { product: { select: { id: true, name: true, images: true, type: true, category: true, eventDate: true, downloadUrl: true, maxCapacity: true } } } },
      store: { select: { id: true, name: true, username: true } },
    },
  });

  const hasMore = rows.length > resolvedTake;
  if (hasMore) rows.pop();
  return { orders: rows, nextCursor: hasMore ? rows[resolvedTake - 1].id : null, hasMore, pageSize: resolvedTake };
}
