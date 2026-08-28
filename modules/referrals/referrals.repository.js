import prisma from "@/lib/prisma";
export const findReferrals = (referrerId) => prisma.referral.findMany({ where: { referrerId }, orderBy: { createdAt: "desc" }, take: 50 });
export const findUserByEmail = (email) => prisma.user.findUnique({ where: { email }, select: { id: true } });
export const findReferralForUser = (referredId) => prisma.referral.findUnique({ where: { referredId }, select: { id: true, referrerId: true } });
export const insertReferral = (referrerId, referredId) => prisma.referral.create({ data: { referrerId, referredId, rewardAmount: 0, status: "PENDING" } });
