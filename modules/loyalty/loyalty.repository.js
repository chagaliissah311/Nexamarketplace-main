import prisma from "@/lib/prisma";
export const ensurePoints = (userId) => prisma.loyaltyPoint.upsert({ where: { userId }, update: {}, create: { userId, balance: 0 } });
export const findTransactions = (userId) => prisma.loyaltyTransaction.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 50 });
export const runLoyaltyTransaction = (work) => prisma.$transaction(work);
