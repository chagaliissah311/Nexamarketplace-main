import prisma from "@/lib/prisma";

export function getSellerNetAmount(order) {
  return Math.round((Number(order.total) - Number(order.platformFee || 0)) * 100) / 100;
}

export async function recordOrderEarnings(tx, order) {
  const platformFee = Number(order.platformFee || 0);
  await tx.sellerLedgerEntry.createMany({
    data: [
      {
        userId: order.store.userId,
        entryType: "EARNING",
        amount: order.total,
        referenceType: "ORDER",
        referenceId: order.id,
        metadata: { paymentMethod: order.paymentMethod || null },
      },
      ...(platformFee > 0 ? [{
        userId: order.store.userId,
        entryType: "PLATFORM_FEE",
        amount: order.platformFee,
        referenceType: "ORDER",
        referenceId: order.id,
        metadata: {},
      }] : []),
    ],
    skipDuplicates: true,
  });
}

export async function recordRefundDebit(tx, refund, { requireEarning = false } = {}) {
  const order = await tx.order.findUnique({ where: { id: refund.orderId }, include: { store: { select: { userId: true } } } });
  if (!order?.store?.userId) return;
  if (requireEarning) {
    const earning = await tx.sellerLedgerEntry.findFirst({
      where: {
        userId: order.store.userId,
        entryType: "EARNING",
        referenceType: "ORDER",
        referenceId: order.id,
      },
      select: { id: true },
    });
    if (!earning) return;
  }
  await tx.sellerLedgerEntry.createMany({
    data: [{
      userId: order.store.userId,
      entryType: "REFUND",
      amount: refund.amount,
      referenceType: "REFUND",
      referenceId: refund.id,
      metadata: { orderId: refund.orderId },
    }],
    skipDuplicates: true,
  });
}

export async function recordWithdrawalDebit(tx, withdrawal) {
  await tx.sellerLedgerEntry.createMany({
    data: [{
      userId: withdrawal.userId,
      entryType: "WITHDRAWAL",
      amount: withdrawal.amount,
      referenceType: "WITHDRAWAL",
      referenceId: withdrawal.id,
      metadata: {},
    }],
    skipDuplicates: true,
  });
}

export function getSellerEarningsSummary(userId) {
  return prisma.sellerLedgerEntry.groupBy({
    by: ["entryType"],
    where: { userId },
    _sum: { amount: true },
  });
}

export function summarizeSellerEarnings(entries) {
  const totals = Object.fromEntries(entries.map(({ entryType, _sum }) => [entryType, Number(_sum.amount || 0)]));
  const grossEarnings = totals.EARNING || 0;
  const platformFees = totals.PLATFORM_FEE || 0;
  const refunds = totals.REFUND || 0;
  const withdrawals = totals.WITHDRAWAL || 0;
  return {
    grossEarnings,
    platformFees,
    refunds,
    withdrawals,
    netEarnings: grossEarnings - platformFees - refunds,
  };
}