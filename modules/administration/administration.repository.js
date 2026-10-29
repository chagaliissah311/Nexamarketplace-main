import prisma, { withDbRetry } from "@/lib/prisma";

export async function checkAdministrationDatabase() {
  await prisma.$queryRaw`SELECT 1`;
}

export function checkAdministrationSchema() {
  return prisma.$queryRaw`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
    AND table_name IN ('Order', 'Product', 'Store', 'User', 'invoice_counters')
  `;
}

async function safeCount(model, args = {}) {
  try { return await model.count(args); } catch { return 0; }
}

async function safeAggregate(model, args) {
  try { return await model.aggregate(args); } catch { return { _sum: {} }; }
}

export async function readAdminDashboard() {
  const sixtyDaysAgo = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
  const [products, orders, stores, revenue, recentOrders, totalApplications, pendingApplications,
    verifiedProfiles, approvedContributions, totalDownloads, flaggedContributions, earnings, periodOrders, categoryItems,
    serviceBookingRevenue, serviceBookings, periodServiceBookings, periodServiceBookingPayments, ticketRevenue,
    voteRevenue, periodVotes, externalTransactionTotals, periodExternalTransactions] = await Promise.all([
    prisma.product.count(),
    prisma.order.count(),
    prisma.store.count(),
    prisma.order.aggregate({ where: { isPaid: true }, _sum: { total: true } }),
    prisma.order.findMany({
      take: 8, orderBy: { createdAt: "desc" },
      select: { id: true, total: true, status: true, createdAt: true, user: { select: { name: true, email: true } }, guestCheckout: { select: { name: true, email: true } } },
    }),
    safeCount(prisma.contributorApplication),
    safeCount(prisma.contributorApplication, { where: { status: "PENDING" } }),
    safeCount(prisma.contributorProfile, { where: { verified: true } }),
    safeCount(prisma.contribution, { where: { status: "APPROVED" } }),
    safeCount(prisma.contributionDownload),
    safeCount(prisma.contribution, { where: { status: "FLAGGED" } }),
    safeAggregate(prisma.contributorProfile, { _sum: { totalEarnings: true } }),
    prisma.order.findMany({
      where: { createdAt: { gte: sixtyDaysAgo } },
      select: { createdAt: true, total: true, isPaid: true, userId: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.orderItem.findMany({
      where: { order: { createdAt: { gte: sixtyDaysAgo } } },
      select: { quantity: true, product: { select: { category: true } } },
    }),
    prisma.serviceBookingPayment.aggregate({ where: { status: "COMPLETED" }, _sum: { amount: true } }),
    safeCount(prisma.serviceBooking),
    prisma.serviceBooking.findMany({
      where: { createdAt: { gte: sixtyDaysAgo } },
      select: { createdAt: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.serviceBookingPayment.findMany({
      where: { status: "COMPLETED", paidAt: { gte: sixtyDaysAgo } },
      select: { amount: true, paidAt: true },
      orderBy: { paidAt: "asc" },
    }),
    prisma.ticket.aggregate({
      where: {
        status: { not: "CANCELLED" },
        order: { is: { isPaid: true } },
      },
      _sum: { price: true },
    }),
    prisma.vote.aggregate({
      where: { paymentStatus: "COMPLETED" },
      _sum: { totalPrice: true },
    }),
    prisma.vote.findMany({
      where: { paymentStatus: "COMPLETED", confirmedAt: { gte: sixtyDaysAgo } },
      select: { totalPrice: true, confirmedAt: true },
      orderBy: { confirmedAt: "asc" },
    }),
    prisma.externalTransaction.groupBy({
      by: ["type"],
      _sum: { amount: true },
    }),
    prisma.externalTransaction.findMany({
      where: { transactionAt: { gte: sixtyDaysAgo } },
      select: { type: true, amount: true, transactionAt: true },
      orderBy: { transactionAt: "asc" },
    }),
  ]);
  const externalTotals = Object.fromEntries(
    externalTransactionTotals.map((row) => [row.type, Number(row._sum.amount || 0)]),
  );
  return {
    products, orders, stores, grossRevenue: revenue._sum.total || 0, recentOrders, periodOrders, categoryItems,
    serviceBookingRevenue: serviceBookingRevenue._sum.amount || 0,
    serviceBookings, periodServiceBookings, periodServiceBookingPayments,
    ticketRevenue: ticketRevenue._sum.price || 0,
    voteRevenue: voteRevenue._sum.totalPrice || 0,
    periodVotes,
    externalIncome: externalTotals.INCOME || 0,
    externalExpenses: externalTotals.EXPENSE || 0,
    periodExternalTransactions,
    contributors: {
      totalApplications, pendingApplications, verifiedProfiles, approvedContributions,
      totalDownloads, flaggedContributions, totalEarnings: earnings._sum.totalEarnings || 0,
    },
  };
}

export async function readPlatformAnalytics() {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [users, stores, products, orders, paidOrders, marketplaceRevenue, refunds, contributions,
    approvedContributions, downloads, votes, completedVotes, voteRevenue, events, tickets,
    ticketRevenue, checkIns, serviceBookings, subscriptions, activeSubscriptions, dailyOrders,
    serviceBookingPayments, serviceBookingRevenue] = await Promise.all([
    prisma.user.count(), prisma.store.count(), prisma.product.count(), prisma.order.count(),
    prisma.order.count({ where: { isPaid: true } }),
    prisma.order.aggregate({ where: { isPaid: true }, _sum: { total: true } }),
    prisma.refund.count(), prisma.contribution.count(), prisma.contribution.count({ where: { status: "APPROVED" } }),
    prisma.contributionDownload.count(), prisma.vote.count(), prisma.vote.count({ where: { paymentStatus: "COMPLETED" } }),
    prisma.vote.aggregate({ where: { paymentStatus: "COMPLETED" }, _sum: { totalPrice: true, voteCount: true } }),
    prisma.event.count(), prisma.ticket.count(), prisma.ticket.aggregate({
      where: { status: { not: "CANCELLED" }, order: { is: { isPaid: true } } },
      _sum: { price: true },
    }),
    prisma.eventCheckIn.count(), safeCount(prisma.serviceBooking), safeCount(prisma.userSubscription),
    safeCount(prisma.userSubscription, { where: { status: "ACTIVE" } }),
    prisma.order.findMany({ where: { createdAt: { gte: thirtyDaysAgo } }, select: { createdAt: true, total: true, isPaid: true } }),
    prisma.serviceBookingPayment.aggregate({ where: { status: "COMPLETED", paidAt: { gte: thirtyDaysAgo } }, _sum: { amount: true } }),
    prisma.serviceBookingPayment.aggregate({ where: { status: "COMPLETED" }, _sum: { amount: true } }),
  ]);
  return { users, stores, products, orders, paidOrders, marketplaceRevenue: marketplaceRevenue._sum.total || 0,
    refunds, contributions, approvedContributions, downloads, votes, completedVotes,
    voteRevenue: voteRevenue._sum.totalPrice || 0, voteCount: voteRevenue._sum.voteCount || 0,
    events, tickets, ticketRevenue: ticketRevenue._sum.price || 0, checkIns, serviceBookings,
    subscriptions, activeSubscriptions, dailyOrders, serviceBookingPayments: serviceBookingPayments._sum.amount || 0,
    serviceBookingRevenue: serviceBookingRevenue._sum.amount || 0 };
}

export async function readActionQueue() {
  const [stores, landlords, verifications, contributors, contributions, withdrawals, disputes, refunds, paymentReviews] = await Promise.all([
    safeCount(prisma.store, { where: { status: "pending" } }),
    safeCount(prisma.landlordVerification, { where: { status: "pending" } }),
    safeCount(prisma.verificationProfile, { where: { identityStatus: "PENDING" } }),
    safeCount(prisma.contributorApplication, { where: { status: "PENDING" } }),
    safeCount(prisma.contribution, { where: { status: { in: ["PENDING", "FLAGGED"] } } }),
    safeCount(prisma.withdrawalRequest, { where: { status: "PENDING" } }),
    safeCount(prisma.dispute, { where: { status: { in: ["OPEN", "VENDOR_RESPONSE", "ARBITRATION"] } } }),
    safeCount(prisma.refund, { where: { status: { in: ["PENDING", "PROCESSING"] } } }),
    safeCount(prisma.order, { where: { OR: [{ status: "REQUIRES_REVIEW" }, { mpesaAmountMismatch: { not: null } }] } }),
  ]);
  return { stores, landlords, verifications, contributors, contributions, withdrawals, disputes, refunds, paymentReviews };
}

export async function searchAdministration(query) {
  const contains = { contains: query, mode: "insensitive" };
  const [users, stores, products, orders] = await Promise.all([
    prisma.user.findMany({ where: { OR: [{ name: contains }, { email: contains }] }, select: { id: true, name: true, email: true, role: true }, take: 6 }),
    prisma.store.findMany({ where: { OR: [{ name: contains }, { username: contains }] }, select: { id: true, name: true, status: true, storeType: true }, take: 6 }),
    prisma.product.findMany({ where: { name: contains }, select: { id: true, name: true, category: true, isAvailable: true }, take: 6 }),
    prisma.order.findMany({ where: { id: { contains: query } }, select: { id: true, status: true, total: true, user: { select: { name: true } } }, take: 6 }),
  ]);
  return { users, stores, products, orders };
}

export function listAdministrationUsers({ query, role, skip, take }) {
  const where = { ...(role ? { role } : {}), ...(query ? { OR: [{ name: { contains: query, mode: "insensitive" } }, { email: { contains: query, mode: "insensitive" } }] } : {}) };
  return Promise.all([
    prisma.user.findMany({ where, skip, take, orderBy: { name: "asc" }, select: { id: true, name: true, email: true, image: true, phoneNumber: true, role: true, store: { select: { id: true, name: true, status: true } }, _count: { select: { buyerOrders: true, votes: true, contributions: true } } } }),
    prisma.user.count({ where }),
  ]);
}

export function findAdministrationUser(id) {
  return prisma.user.findUnique({ where: { id }, include: {
    store: true, vendorBalance: true, verificationProfile: { include: { auditLogs: { orderBy: { createdAt: "desc" }, take: 10 } } },
    buyerOrders: { orderBy: { createdAt: "desc" }, take: 20, include: { store: { select: { name: true } }, refunds: true } },
    votes: { orderBy: { createdAt: "desc" }, take: 20, include: { option: { select: { name: true } } } },
    contributorProfiles: true, contributorApplications: true, contributions: { orderBy: { createdAt: "desc" }, take: 20 },
    refunds: { orderBy: { createdAt: "desc" }, take: 20 },
    _count: { select: { buyerOrders: true, votes: true, contributions: true, reviews: true, favorites: true, notifications: true } },
  } });
}

export function setAdministrationUserRole(id, role) { return prisma.user.update({ where: { id }, data: { role }, select: { id: true, name: true, email: true, role: true } }); }
export function findAdministrationRole(id) {
  return withDbRetry(() => prisma.user.findUnique({ where: { id }, select: { role: true } }));
}
export function upsertAdministrationUser(id, { email, name, image }) {
  return prisma.user.upsert({ where: { id }, update: { role: "ADMIN" }, create: { id, email: email.toLowerCase(), name, image, role: "ADMIN" } });
}

export function listAdministrationAuditLogs(skip, take) {
  return Promise.all([prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, skip, take }), prisma.auditLog.count()]);
}

export function insertAdministrationAuditLog(data) {
  return prisma.auditLog.create({ data });
}

export function queryAdministrationAuditLogs(where, skip, take) {
  return Promise.all([prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip, take }), prisma.auditLog.count({ where })]);
}
