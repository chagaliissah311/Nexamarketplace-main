import prisma from "@/lib/prisma";

export function listCreatorApplications() {
  return prisma.creatorApplication.findMany({ orderBy: { createdAt: "desc" }, include: { user: { select: { id: true, name: true, email: true } } } });
}

export function moderateCreatorApplication(id, status, reviewedBy) {
  return prisma.$transaction(async (tx) => {
    const application = await tx.creatorApplication.update({ where: { id }, data: { status, reviewedBy, reviewedAt: status === "pending" ? null : new Date() } });
    if (status === "approved" && application.userId) {
      await tx.user.updateMany({ where: { id: application.userId, role: "BUYER" }, data: { role: "VENDOR" } });
    }
    return application;
  });
}

export function findCreatorApplicationForUser(userId) { return prisma.creatorApplication.findFirst({ where: { userId } }); }
export function createCreatorApplication(data) { return prisma.creatorApplication.create({ data }); }
export function listCreatorUpdates(creatorId) {
  return prisma.creatorUpdate.findMany({ where: creatorId ? { creatorId } : {}, orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }] });
}
export function findApprovedCreatorApplication(id) {
  return prisma.creatorApplication.findFirst({ where: { id, status: "approved" }, select: { userId: true, status: true } });
}
export function createCreatorUpdate(data) { return prisma.creatorUpdate.create({ data }); }
