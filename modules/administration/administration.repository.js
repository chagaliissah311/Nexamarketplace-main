import prisma from "@/lib/prisma";

async function safeCount(model, args = {}) {
  try { return await model.count(args); } catch { return 0; }
}

async function safeAggregate(model, args) {
  try { return await model.aggregate(args); } catch { return { _sum: {} }; }
}

export async function readAdminDashboard() {
  const [products, orders, stores, revenue, recentOrders, totalApplications, pendingApplications,
    verifiedProfiles, approvedContributions, totalDownloads, flaggedContributions, earnings] = await Promise.all([
    prisma.product.count(),
    prisma.order.count(),
    prisma.store.count(),
    prisma.order.aggregate({ where: { isPaid: true }, _sum: { total: true } }),
    prisma.order.findMany({ take: 20, orderBy: { createdAt: "desc" }, select: { createdAt: true, total: true, id: true } }),
    safeCount(prisma.contributorApplication),
    safeCount(prisma.contributorApplication, { where: { status: "PENDING" } }),
    safeCount(prisma.contributorProfile, { where: { verified: true } }),
    safeCount(prisma.contribution, { where: { status: "APPROVED" } }),
    safeCount(prisma.contributionDownload),
    safeCount(prisma.contribution, { where: { status: "FLAGGED" } }),
    safeAggregate(prisma.contributorProfile, { _sum: { totalEarnings: true } }),
  ]);
  return {
    products, orders, stores, grossRevenue: revenue._sum.total || 0, recentOrders,
    contributors: {
      totalApplications, pendingApplications, verifiedProfiles, approvedContributions,
      totalDownloads, flaggedContributions, totalEarnings: earnings._sum.totalEarnings || 0,
    },
  };
}
