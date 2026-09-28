import prisma from "@/lib/prisma";

const PAYMENT_METHOD_LABELS = {
  MPESA: "M-Pesa",
  PESAPAL: "Pesapal",
  PAYHERO: "PayHero",
  STRIPE: "Stripe",
  PAYPAL: "PayPal",
  CREDIT_CARD: "Credit Card",
};

const ORDER_STATUS_LABELS = {
  ORDER_PLACED: "Placed",
  BOOKING_REQUESTED: "Requested",
  CONFIRMED: "Confirmed",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  VIEWING_SCHEDULED: "Viewing Scheduled",
  VIEWING_COMPLETED: "Viewing Completed",
  DISPUTED: "Disputed",
  REFUNDED: "Refunded",
  REQUIRES_REVIEW: "Needs Review",
  EXPIRED: "Expired",
  DELIVERED: "Delivered",
};

const BOOKING_STATUS_LABELS = {
  INQUIRY: "Inquiry",
  QUOTED: "Quoted",
  ACCEPTED: "Accepted",
  DEPOSIT_PENDING: "Deposit Pending",
  CONFIRMED: "Confirmed",
  IN_PROGRESS: "In Progress",
  DELIVERED: "Delivered",
  BALANCE_PENDING: "Balance Pending",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  DISPUTED: "Disputed",
};

const VOTE_PAYMENT_STATUS_LABELS = {
  PENDING: "Pending",
  PROCESSING: "Processing",
  COMPLETED: "Completed",
  FAILED: "Failed",
  EXPIRED: "Expired",
  REFUNDED: "Refunded",
};

const PAYOUT_STATUS_LABELS = {
  PENDING: "Pending",
  PROCESSING: "Processing",
  COMPLETED: "Completed",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
};

const REFUND_STATUS_LABELS = {
  PENDING: "Pending",
  PROCESSING: "Processing",
  PROCESSED: "Processed",
  FAILED: "Failed",
};

function normalizeOrder(order) {
  return {
    id: order.id,
    kind: "order",
    type: "Marketplace Order",
    status: ORDER_STATUS_LABELS[order.status] || order.status,
    amount: Number(order.total || 0),
    currency: "KES",
    paymentMethod: PAYMENT_METHOD_LABELS[order.paymentMethod] || order.paymentMethod || "Unknown",
    userId: order.userId,
    user: order.user ? { name: order.user.name, email: order.user.email } : null,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    reference: order.checkoutRequestId || order.pesapalTrackingId || order.payheroReference || null,
  };
}

function normalizeServiceBookingPayment(payment) {
  const booking = payment.booking;
  return {
    id: payment.id,
    kind: "service_booking_payment",
    type: `Service Booking ${payment.type}`,
    status: payment.status,
    amount: Number(payment.amount || 0),
    currency: booking?.currency || "KES",
    paymentMethod: payment.payheroReference
      ? (payment.payheroReference.startsWith("SBP-MP-") ? "M-Pesa" : payment.payheroReference.startsWith("SBP-PP-") ? "Pesapal" : "PayHero")
      : "Unknown",
    userId: booking?.buyerId,
    user: booking?.buyer ? { name: booking.buyer.name, email: booking.buyer.email } : null,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
    reference: payment.payheroReference || payment.providerReference || null,
    bookingId: payment.bookingId,
    productName: booking?.product?.name || null,
  };
}

function normalizeVote(vote) {
  return {
    id: vote.id,
    kind: "vote",
    type: "Vote Payment",
    status: VOTE_PAYMENT_STATUS_LABELS[vote.paymentStatus] || vote.paymentStatus,
    amount: Number(vote.totalPrice || 0),
    currency: "KES",
    paymentMethod: vote.paymentMethod || "Unknown",
    userId: vote.userId,
    user: vote.user ? { name: vote.user.name, email: vote.user.email } : null,
    createdAt: vote.createdAt,
    updatedAt: vote.updatedAt,
    reference: vote.paymentRef || vote.checkoutRequestId || vote.pesapalTrackingId || null,
  };
}

function normalizeContributionOrder(order) {
  return {
    id: order.id,
    kind: "contribution_order",
    type: "Contribution Order",
    status: order.isPaid ? "Completed" : "Pending",
    amount: Number(order.amount || 0),
    currency: "KES",
    paymentMethod: PAYMENT_METHOD_LABELS[order.paymentMethod] || order.paymentMethod || "Unknown",
    userId: order.userId,
    user: order.user ? { name: order.user.name, email: order.user.email } : null,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    reference: order.checkoutRequestId || order.pesapalTrackingId || null,
  };
}

function normalizePayout(payout) {
  return {
    id: payout.id,
    kind: "payout",
    type: "Payout",
    status: PAYOUT_STATUS_LABELS[payout.status] || payout.status,
    amount: Number(payout.amount || 0),
    currency: "KES",
    paymentMethod: payout.mpesaReceipt ? "M-Pesa" : "Unknown",
    userId: payout.userId,
    user: payout.user ? { name: payout.user.name, email: payout.user.email } : null,
    createdAt: payout.createdAt,
    updatedAt: payout.updatedAt,
    reference: payout.mpesaReceipt || null,
  };
}

function normalizeWithdrawal(withdrawal) {
  return {
    id: withdrawal.id,
    kind: "withdrawal",
    type: "Withdrawal",
    status: PAYOUT_STATUS_LABELS[withdrawal.status] || withdrawal.status,
    amount: Number(withdrawal.amount || 0),
    currency: "KES",
    paymentMethod: "M-Pesa",
    userId: withdrawal.userId,
    user: withdrawal.user ? { name: withdrawal.user.name, email: withdrawal.user.email } : null,
    createdAt: withdrawal.createdAt,
    updatedAt: withdrawal.updatedAt,
    reference: withdrawal.receipt || null,
  };
}

function normalizeRefund(refund) {
  return {
    id: refund.id,
    kind: "refund",
    type: "Refund",
    status: REFUND_STATUS_LABELS[refund.status] || refund.status,
    amount: Number(refund.amount || 0),
    currency: "KES",
    paymentMethod: "Unknown",
    userId: refund.userId,
    user: refund.user ? { name: refund.user.name, email: refund.user.email } : null,
    createdAt: refund.createdAt,
    updatedAt: refund.updatedAt,
    reference: null,
  };
}

export async function readAllTransactions({ cursor, take = 50, kind, status } = {}) {
  const resolvedTake = Math.min(Math.max(take, 1), 100);
  const skip = cursor ? 1 : 0;

  const [ordersResult, bookingsResult, votesResult, contributionsResult, payoutsResult, withdrawalsResult, refundsResult] = await Promise.all([
    prisma.order.findMany({
      take: resolvedTake + skip,
      ...(cursor ? { cursor: { id: cursor }, skip } : {}),
      orderBy: { createdAt: "desc" },
      include: { user: { select: { name: true, email: true } } },
      where: { ...(kind && kind !== "order" ? { id: { contains: "" } } : {}), ...(status && status !== "all" ? { status } : {}) },
    }),
    prisma.serviceBookingPayment.findMany({
      take: resolvedTake + skip,
      ...(cursor ? { cursor: { id: cursor }, skip } : {}),
      orderBy: { createdAt: "desc" },
      include: { booking: { include: { buyer: { select: { name: true, email: true } }, product: { select: { name: true } }, currency: true } } },
      where: { ...(status && status !== "all" ? { status } : {}) },
    }),
    prisma.vote.findMany({
      take: resolvedTake + skip,
      ...(cursor ? { cursor: { id: cursor }, skip } : {}),
      orderBy: { createdAt: "desc" },
      include: { user: { select: { name: true, email: true } } },
      where: { ...(status && status !== "all" ? { paymentStatus: status } : {}) },
    }),
    prisma.contributionOrder.findMany({
      take: resolvedTake + skip,
      ...(cursor ? { cursor: { id: cursor }, skip } : {}),
      orderBy: { createdAt: "desc" },
      include: { user: { select: { name: true, email: true } } },
      where: { ...(status && status !== "all" ? { isPaid: status === "completed" } : {}) },
    }),
    prisma.payoutTransaction.findMany({
      take: resolvedTake + skip,
      ...(cursor ? { cursor: { id: cursor }, skip } : {}),
      orderBy: { createdAt: "desc" },
      include: { user: { select: { name: true, email: true } } },
      where: { ...(status && status !== "all" ? { status } : {}) },
    }),
    prisma.withdrawalRequest.findMany({
      take: resolvedTake + skip,
      ...(cursor ? { cursor: { id: cursor }, skip } : {}),
      orderBy: { createdAt: "desc" },
      include: { user: { select: { name: true, email: true } } },
      where: { ...(status && status !== "all" ? { status } : {}) },
    }),
    prisma.refund.findMany({
      take: resolvedTake + skip,
      ...(cursor ? { cursor: { id: cursor }, skip } : {}),
      orderBy: { createdAt: "desc" },
      include: { user: { select: { name: true, email: true } } },
      where: { ...(status && status !== "all" ? { status } : {}) },
    }),
  ]);

  const orders = ordersResult.map(normalizeOrder);
  const bookings = bookingsResult.map(normalizeServiceBookingPayment);
  const votes = votesResult.map(normalizeVote);
  const contributions = contributionsResult.map(normalizeContributionOrder);
  const payouts = payoutsResult.map(normalizePayout);
  const withdrawals = withdrawalsResult.map(normalizeWithdrawal);
  const refunds = refundsResult.map(normalizeRefund);

  let all = [...orders, ...bookings, ...votes, ...contributions, ...payouts, ...withdrawals, ...refunds];

  all.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const hasMore = all.length > resolvedTake;
  if (hasMore) all = all.slice(0, resolvedTake);

  return { transactions: all, hasMore, nextCursor: hasMore ? all[all.length - 1]?.id : null };
}

export async function readTransactionSummary() {
  const [orderRevenue, serviceBookingRevenue, voteRevenue, contributionRevenue,
    totalOrders, totalBookings, totalVotes, totalContributions,
    totalPayouts, totalWithdrawals, totalRefunds,
    pendingPayouts, pendingWithdrawals, pendingRefunds] = await Promise.all([
    prisma.order.aggregate({ where: { isPaid: true }, _sum: { total: true } }),
    prisma.serviceBookingPayment.aggregate({ where: { status: "COMPLETED" }, _sum: { amount: true } }),
    prisma.vote.aggregate({ where: { paymentStatus: "COMPLETED" }, _sum: { totalPrice: true } }),
    prisma.contributionOrder.aggregate({ where: { isPaid: true }, _sum: { amount: true } }),
    prisma.order.count(),
    prisma.serviceBookingPayment.count(),
    prisma.vote.count(),
    prisma.contributionOrder.count(),
    prisma.payoutTransaction.count(),
    prisma.withdrawalRequest.count(),
    prisma.refund.count(),
    prisma.payoutTransaction.count({ where: { status: "PENDING" } }),
    prisma.withdrawalRequest.count({ where: { status: "PENDING" } }),
    prisma.refund.count({ where: { status: "PENDING" } }),
  ]);

  return {
    totalRevenue: (orderRevenue._sum.total || 0) + (serviceBookingRevenue._sum.amount || 0) + (voteRevenue._sum.totalPrice || 0) + (contributionRevenue._sum.amount || 0),
    orderRevenue: orderRevenue._sum.total || 0,
    serviceBookingRevenue: serviceBookingRevenue._sum.amount || 0,
    voteRevenue: voteRevenue._sum.totalPrice || 0,
    contributionRevenue: contributionRevenue._sum.amount || 0,
    totalOrders,
    totalBookings,
    totalVotes,
    totalContributions,
    totalPayouts,
    totalWithdrawals,
    totalRefunds,
    pendingPayouts,
    pendingWithdrawals,
    pendingRefunds,
  };
}
