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
