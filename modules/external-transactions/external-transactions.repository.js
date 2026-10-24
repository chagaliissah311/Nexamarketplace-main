import prisma from "@/lib/prisma";

export async function findExternalTransactions() {
  const [transactions, totals, count] = await Promise.all([
    prisma.externalTransaction.findMany({
      orderBy: [{ transactionAt: "desc" }, { createdAt: "desc" }],
      take: 100,
    }),
    prisma.externalTransaction.groupBy({
      by: ["type"],
      _sum: { amount: true },
    }),
    prisma.externalTransaction.count(),
  ]);
  const amounts = Object.fromEntries(totals.map((row) => [row.type, Number(row._sum.amount || 0)]));
  return {
    transactions,
    total: count,
    income: amounts.INCOME || 0,
    expenses: amounts.EXPENSE || 0,
  };
}

export function insertExternalTransaction(data) {
  return prisma.externalTransaction.create({ data });
}
