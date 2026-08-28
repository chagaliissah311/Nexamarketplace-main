import prisma from "@/lib/prisma";

export const findActivePlans = () => prisma.subscriptionPlan.findMany({ where: { isActive: true }, include: { store: { select: { name: true } } }, orderBy: { price: "asc" } });
export const findPlanBySlug = (slug) => prisma.subscriptionPlan.findUnique({ where: { slug }, select: { id: true } });
export const findActivePlan = (id) => prisma.subscriptionPlan.findFirst({ where: { id, isActive: true }, select: { id: true, trialDays: true, interval: true } });
export const insertPlan = (data) => prisma.subscriptionPlan.create({ data });
export const findUserSubscriptions = (userId) => prisma.userSubscription.findMany({ where: { userId, status: "ACTIVE" }, include: { plan: { select: { name: true, price: true, interval: true, slug: true, storeId: true } } }, orderBy: { createdAt: "desc" } });
export const findActiveUserPlan = (userId, planId) => prisma.userSubscription.findFirst({ where: { userId, planId, status: "ACTIVE" }, select: { id: true } });
export const insertUserSubscription = (data) => prisma.userSubscription.create({ data });
