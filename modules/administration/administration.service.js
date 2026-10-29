import { checkAdministrationDatabase, checkAdministrationSchema, findAdministrationRole, findAdministrationUser, insertAdministrationAuditLog, listAdministrationAuditLogs, listAdministrationUsers, queryAdministrationAuditLogs, readActionQueue, readAdminDashboard, readPlatformAnalytics, searchAdministration, setAdministrationUserRole, upsertAdministrationUser } from "./administration.repository.js";
import logger from '@/lib/logger'
import { getPoolStats } from '@/lib/prisma'

export async function getAdministrationDependencyHealth() {
  const dbStart = Date.now();
  await checkAdministrationDatabase();
  const database = { status: "up", durationMs: Date.now() - dbStart };
  const tables = await checkAdministrationSchema();
  const schema = {
    status: tables.length === 5 ? "ok" : "partial",
    tablesFound: tables.map((row) => row.table_name),
  };
  return { database, schema, pool: getPoolStats() };
}

export async function getAdminDashboard() {
  const dashboard = await readAdminDashboard();
  const now = Date.now();
  const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
  const current = dashboard.periodOrders.filter((order) => new Date(order.createdAt).getTime() >= thirtyDaysAgo);
  const previous = dashboard.periodOrders.filter((order) => new Date(order.createdAt).getTime() < thirtyDaysAgo);
  const currentServiceBookings = dashboard.periodServiceBookings.filter((booking) => new Date(booking.createdAt).getTime() >= thirtyDaysAgo);
  const previousServiceBookings = dashboard.periodServiceBookings.filter((booking) => new Date(booking.createdAt).getTime() < thirtyDaysAgo);
  const currentServicePayments = dashboard.periodServiceBookingPayments.filter((payment) => new Date(payment.paidAt).getTime() >= thirtyDaysAgo);
  const previousServicePayments = dashboard.periodServiceBookingPayments.filter((payment) => new Date(payment.paidAt).getTime() < thirtyDaysAgo);
  const periodVotes = dashboard.periodVotes || [];
  const currentVotes = periodVotes.filter((vote) => new Date(vote.confirmedAt).getTime() >= thirtyDaysAgo);
  const previousVotes = periodVotes.filter((vote) => new Date(vote.confirmedAt).getTime() < thirtyDaysAgo);
  const periodExternalTransactions = dashboard.periodExternalTransactions || [];
  const currentExternalIncome = periodExternalTransactions.filter((transaction) =>
    transaction.type === "INCOME" && new Date(transaction.transactionAt).getTime() >= thirtyDaysAgo
  );
  const previousExternalIncome = periodExternalTransactions.filter((transaction) =>
    transaction.type === "INCOME" && new Date(transaction.transactionAt).getTime() < thirtyDaysAgo
  );
  const sumPaid = (orders) => orders.filter((order) => order.isPaid).reduce((sum, order) => sum + Number(order.total || 0), 0);
  const sumPayments = (payments) => payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
  const sumVotes = (votes) => votes.reduce((sum, vote) => sum + Number(vote.totalPrice || 0) / 100, 0);
  const conversion = (orders) => orders.length ? (orders.filter((order) => order.isPaid).length / orders.length) * 100 : 0;
  const change = (next, prior) => prior ? ((next - prior) / prior) * 100 : next ? 100 : 0;
  const currentRevenue = sumPaid(current) + sumPayments(currentServicePayments) + sumVotes(currentVotes) + sumPayments(currentExternalIncome);
  const previousRevenue = sumPaid(previous) + sumPayments(previousServicePayments) + sumVotes(previousVotes) + sumPayments(previousExternalIncome);
  const marketplaceRevenue = Number(dashboard.grossRevenue || 0);
  const serviceBookingRevenue = Number(dashboard.serviceBookingRevenue || 0);
  const votingRevenue = Number(dashboard.voteRevenue || 0) / 100;
  const externalIncome = Number(dashboard.externalIncome || 0);
  const externalExpenses = Number(dashboard.externalExpenses || 0);
  const totalMoneyReceived = marketplaceRevenue + serviceBookingRevenue + votingRevenue + externalIncome;
  const currentUsers = new Set(current.map((order) => order.userId).filter(Boolean)).size;
  const previousUsers = new Set(previous.map((order) => order.userId).filter(Boolean)).size;
  const revenueByDay = new Map();
  for (let day = 29; day >= 0; day -= 1) {
    const date = new Date(now - day * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    revenueByDay.set(date, 0);
  }
  current.filter((order) => order.isPaid).forEach((order) => {
    const date = new Date(order.createdAt).toISOString().slice(0, 10);
    revenueByDay.set(date, (revenueByDay.get(date) || 0) + Number(order.total || 0));
  });
  currentServicePayments.forEach((payment) => {
    const date = new Date(payment.paidAt).toISOString().slice(0, 10);
    revenueByDay.set(date, (revenueByDay.get(date) || 0) + Number(payment.amount || 0));
  });
  currentVotes.forEach((vote) => {
    const date = new Date(vote.confirmedAt).toISOString().slice(0, 10);
    revenueByDay.set(date, (revenueByDay.get(date) || 0) + Number(vote.totalPrice || 0) / 100);
  });
  currentExternalIncome.forEach((transaction) => {
    const date = new Date(transaction.transactionAt).toISOString().slice(0, 10);
    revenueByDay.set(date, (revenueByDay.get(date) || 0) + Number(transaction.amount || 0));
  });
  const categoryMap = new Map();
  dashboard.categoryItems.forEach((item) => {
    const category = String(item.product?.category || "Other").replaceAll("_", " ");
    categoryMap.set(category, (categoryMap.get(category) || 0) + item.quantity);
  });
  return {
    products: dashboard.products, orders: dashboard.orders, stores: dashboard.stores, serviceBookings: dashboard.serviceBookings,
    grossRevenue: totalMoneyReceived, totalMoneyReceived, externalIncome, externalExpenses,
    netAfterExternalExpenses: totalMoneyReceived - externalExpenses,
    revenueBreakdown: {
      marketplaceOrders: marketplaceRevenue,
      ticketSalesIncludedInMarketplaceOrders: Number(dashboard.ticketRevenue || 0),
      serviceBookings: serviceBookingRevenue,
      voting: votingRevenue,
      externalIncome,
      externalExpenses,
    },
    recentOrders: dashboard.recentOrders, contributors: dashboard.contributors,
    platformRevenue: Math.round((marketplaceRevenue + serviceBookingRevenue) * 0.1 * 100) / 100,
    kpis: {
      totalRevenue: { value: currentRevenue, change: change(currentRevenue, previousRevenue) },
      activeUsers: { value: currentUsers, change: change(currentUsers, previousUsers) },
      newOrders: { value: current.length, change: change(current.length, previous.length) },
      serviceBookings: { value: currentServiceBookings.length, change: change(currentServiceBookings.length, previousServiceBookings.length) },
      conversionRate: { value: conversion(current), change: change(conversion(current), conversion(previous)) },
    },
    revenueSeries: [...revenueByDay].map(([date, revenue]) => ({ date, revenue })),
    ordersByCategory: [...categoryMap].map(([category, orders]) => ({ category, orders })).sort((a, b) => b.orders - a.orders).slice(0, 8),
  };
}

export async function getPlatformAnalytics() {
  const data = await readPlatformAnalytics();
  const trend = new Map();
  for (let day = 29; day >= 0; day -= 1) {
    const date = new Date(Date.now() - day * 86400000).toISOString().slice(0, 10);
    trend.set(date, { date, orders: 0, revenue: 0 });
  }
  data.dailyOrders.forEach((order) => {
    const key = new Date(order.createdAt).toISOString().slice(0, 10);
    const point = trend.get(key); if (!point) return;
    point.orders += 1; if (order.isPaid) point.revenue += Number(order.total || 0);
  });
  return {
    ...data, dailyOrders: undefined, trend: [...trend.values()],
    conversionRate: data.orders ? (data.paidOrders / data.orders) * 100 : 0,
    contributionApprovalRate: data.contributions ? (data.approvedContributions / data.contributions) * 100 : 0,
    voteCompletionRate: data.votes ? (data.completedVotes / data.votes) * 100 : 0,
    checkInRate: data.tickets ? (data.checkIns / data.tickets) * 100 : 0,
    totalRevenue: data.marketplaceRevenue + Number(data.voteRevenue || 0) / 100 + data.serviceBookingRevenue,
  };
}

export async function getAdminCommandCenter(query = "") {
  const queue = await readActionQueue();
  const actions = [
    ["Store applications", queue.stores, "/admin/stores", "warning"],
    ["Rental applications", queue.landlords, "/admin/manage-rentals", "warning"],
    ["Identity verifications", queue.verifications, "/admin/verifications", "warning"],
    ["Contributor reviews", queue.contributors + queue.contributions, "/admin/contributors", "info"],
    ["Payout requests", queue.withdrawals, "/admin/payouts", "critical"],
    ["Open disputes", queue.disputes, "/admin/disputes", "critical"],
    ["Refund requests", queue.refunds, "/admin/orders", "critical"],
    ["Payment reviews", queue.paymentReviews, "/admin/orders", "critical"],
  ].map(([label, count, href, severity]) => ({ label, count, href, severity })).filter((item) => item.count > 0);
  const normalized = String(query || "").trim();
  return { actions, total: actions.reduce((sum, item) => sum + item.count, 0), results: normalized.length >= 2 ? await searchAdministration(normalized) : null };
}

export async function getAdministrationUsers({ query = "", role = "", page = 1, limit = 25 } = {}) {
  const resolvedPage = Math.max(Number(page) || 1, 1); const resolvedLimit = Math.min(Math.max(Number(limit) || 25, 1), 100);
  const normalizedRole = ["ADMIN", "VENDOR", "BUYER"].includes(role) ? role : undefined;
  const [users, total] = await listAdministrationUsers({ query: String(query).trim(), role: normalizedRole, skip: (resolvedPage - 1) * resolvedLimit, take: resolvedLimit });
  return { users, total, page: resolvedPage, limit: resolvedLimit, pages: Math.max(Math.ceil(total / resolvedLimit), 1) };
}

export function getAdministrationUser(id) { return findAdministrationUser(id); }
export function changeAdministrationUserRole(id, role) {
  if (!["ADMIN", "VENDOR", "BUYER"].includes(role)) throw new Error("INVALID_ROLE");
  return setAdministrationUserRole(id, role);
}
export async function getAdministrationAuditLogs(page = 1, limit = 50) { const resolvedPage = Math.max(Number(page) || 1, 1); const resolvedLimit = Math.min(Math.max(Number(limit) || 50, 1), 100); const [logs, total] = await listAdministrationAuditLogs((resolvedPage - 1) * resolvedLimit, resolvedLimit); return { logs, total, page: resolvedPage, pages: Math.max(Math.ceil(total / resolvedLimit), 1) }; }
export async function isAdministrationUserAdmin(id) { return (await findAdministrationRole(id))?.role === "ADMIN"; }
export const provisionAdministrationUser = (id, profile) => upsertAdministrationUser(id, profile);
export async function createAuditLog({ userId, entityType, entityId, action, details = {}, ipAddress, userAgent }) {
  try {
    await insertAdministrationAuditLog({ userId: userId || null, entityType, entityId: entityId || 'unknown', action, details: { ...details, ...(ipAddress ? { ipAddress } : {}), ...(userAgent ? { userAgent } : {}) } });
    return true;
  } catch (error) {
    logger.error({ err: error, entityType, entityId, action }, 'Failed to create audit log');
    return false;
  }
}
export async function getAuditLogs({ userId, entityType, entityId, action, page = 1, limit = 50 } = {}) {
  const where = { ...(userId ? { userId } : {}), ...(entityType ? { entityType } : {}), ...(entityId && entityId !== 'unknown' ? { entityId } : {}), ...(action ? { action } : {}) };
  const [logs, total] = await queryAdministrationAuditLogs(where, (page - 1) * limit, limit);
  return { logs, total, page, limit };
}
