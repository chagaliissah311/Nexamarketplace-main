import prisma from "@/lib/prisma";

export async function findAdminOrders({ cursor, take = 50, where = {} } = {}) {
  const resolvedTake = Math.min(Math.max(take, 1), 100);
  const rows = await prisma.order.findMany({
    where,
    take: resolvedTake + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    orderBy: { createdAt: "desc" },
    include: {
      user: { select: { name: true, email: true } },
      orderItems: { include: { product: { select: { name: true, images: true, category: true, type: true, storeId: true } } } },
    },
  });

  const hasMore = rows.length > resolvedTake;
  if (hasMore) rows.pop();
  return { orders: rows, nextCursor: hasMore ? rows[resolvedTake - 1].id : null, hasMore, pageSize: resolvedTake };
}

export async function updateOrderStatus(orderId, status) {
  if (!orderId || !status) throw new Error("orderId and status are required");
  const normalized = String(status).toUpperCase();
  const allowed = ["ORDER_PLACED", "BOOKING_REQUESTED", "CONFIRMED", "COMPLETED", "CANCELLED", "VIEWING_SCHEDULED", "VIEWING_COMPLETED", "DISPUTED", "REFUNDED", "DELIVERED", "REQUIRES_REVIEW", "EXPIRED"];
  if (!allowed.includes(normalized)) throw new Error(`Invalid status: ${status}`);

  return prisma.order.update({
    where: { id: orderId },
    data: { status: normalized },
  });
}

export async function getAdminDashboardStats() {
  const [productsCount, ordersCount, storesCount, revenueAgg, recentOrders] = await prisma.$transaction([
    prisma.product.count(),
    prisma.order.count(),
    prisma.store.count(),
    prisma.order.aggregate({ where: { isPaid: true }, _sum: { total: true } }),
    prisma.order.findMany({ take: 20, orderBy: { createdAt: "desc" }, select: { createdAt: true, total: true, id: true } }),
  ]);

  const grossRevenue = revenueAgg?._sum?.total || 0;
  const platformRevenue = Math.round(grossRevenue * 0.10 * 100) / 100;

  return {
    productsCount, ordersCount, storesCount, grossRevenue, platformRevenue, recentOrders,
  };
}
