import prisma from "@/lib/prisma";

export function findFundraisingAdminMembership(userId) {
  return prisma.fundraisingAdminMembership.findUnique({ where: { userId }, select: { userId: true, role: true, isActive: true } });
}

export function listFundraisingAdminMemberships() {
  return prisma.fundraisingAdminMembership.findMany({
    orderBy: [{ role: "asc" }, { createdAt: "desc" }],
    select: { id: true, userId: true, role: true, isActive: true, createdAt: true, user: { select: { name: true, email: true } } },
  });
}

export function findFundraisingAdminTargetUser(userId) {
  return prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
}

export function upsertFundraisingAdminMembership(userId, role, grantedById) {
  return prisma.fundraisingAdminMembership.upsert({
    where: { userId },
    create: { userId, role, grantedById, isActive: true },
    update: { role, grantedById, isActive: true },
    select: { id: true, userId: true, role: true, isActive: true },
  });
}

export function deactivateFundraisingAdminMembership(userId) {
  return prisma.fundraisingAdminMembership.updateMany({ where: { userId }, data: { isActive: false } });
}

export function disableFundraisingAdminMembership(userId, grantedById) {
  return prisma.fundraisingAdminMembership.upsert({
    where: { userId },
    create: { userId, role: "moderator", isActive: false, grantedById },
    update: { isActive: false, grantedById },
    select: { id: true, userId: true, role: true, isActive: true },
  });
}