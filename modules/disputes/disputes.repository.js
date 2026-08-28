import prisma from "@/lib/prisma";

export function listDisputesForAdmin() {
  return prisma.dispute.findMany({ orderBy: { createdAt: "desc" }, include: { order: { include: {
    user: { select: { id: true, name: true, email: true } }, store: { select: { id: true, name: true } },
  } } } });
}
export function findDisputeForModeration(id) { return prisma.dispute.findUnique({ where: { id }, include: { order: true } }); }
export function listDisputesForUser(userId, status) {
  return prisma.dispute.findMany({
    where: {
      OR: [{ openedBy: userId }, { order: { userId } }, { order: { store: { userId } } }],
      ...(status ? { status } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: { order: { include: { store: { select: { userId: true, name: true } } } } },
  });
}
export function findDisputeForUser(id, userId, details = false) {
  return prisma.dispute.findFirst({
    where: { id, OR: [{ openedBy: userId }, { order: { userId } }, { order: { store: { userId } } }] },
    include: details
      ? { evidence: { orderBy: { createdAt: "asc" } }, timeline: { orderBy: { createdAt: "asc" } } }
      : { order: { include: { store: { select: { userId: true } } } } },
  });
}
export function insertDisputeEvidence(disputeId, userId, data) {
  return prisma.$transaction(async (tx) => {
    const evidence = await tx.disputeEvidence.create({ data: { disputeId, submittedBy: userId, ...data } });
    await tx.disputeTimeline.create({ data: { disputeId, actorId: userId, action: "EVIDENCE_ADDED", note: data.kind } });
    return evidence;
  });
}
