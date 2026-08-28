import prisma from "@/lib/prisma";

export function listDisputesForAdmin() {
  return prisma.dispute.findMany({ orderBy: { createdAt: "desc" }, include: { order: { include: {
    user: { select: { id: true, name: true, email: true } }, store: { select: { id: true, name: true } },
  } } } });
}
export function findDisputeForModeration(id) { return prisma.dispute.findUnique({ where: { id }, include: { order: true } }); }
