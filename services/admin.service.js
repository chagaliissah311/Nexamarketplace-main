import prisma from "@/lib/prisma";

export async function findAdminDashboardStats() {
  const [productsCount, ordersCount, storesCount, revenueAgg, recentOrders] = await prisma.$transaction([
    prisma.product.count(),
    prisma.order.count(),
    prisma.store.count(),
    prisma.order.aggregate({ where: { isPaid: true }, _sum: { total: true } }),
    prisma.order.findMany({ take: 20, orderBy: { createdAt: "desc" }, select: { createdAt: true, total: true, id: true } }),
  ]);

  const grossRevenue = revenueAgg?._sum?.total || 0;
  const platformRevenue = Math.round(grossRevenue * 0.10 * 100) / 100;

  return { productsCount, ordersCount, storesCount, grossRevenue, platformRevenue, recentOrders };
}

export async function upsertAdminUser(targetUserId, { email, name, image }) {
  return prisma.user.upsert({
    where: { id: targetUserId },
    update: { role: "ADMIN" },
    create: { id: targetUserId, email: email.toLowerCase(), name, image, role: "ADMIN" },
  });
}

export async function isUserAdmin(userId) {
  const dbUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });
  return dbUser?.role === "ADMIN";
}
