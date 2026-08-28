import prisma from "@/lib/prisma";

export function findInstitutionByName(name) {
  return prisma.institution.findFirst({ where: { name: { equals: name, mode: "insensitive" } }, select: { name: true } });
}

export function findContributorProfiles(userIds) {
  return prisma.contributorProfile.findMany({
    where: { userId: { in: userIds } },
    include: { user: { select: { name: true, image: true } } },
  });
}

export function updateContribution(id, data) { return prisma.contribution.update({ where: { id }, data }); }

export function findDownloadableContribution(id) {
  return prisma.contribution.findFirst({ where: { id, status: "APPROVED", isArchived: false } });
}

export function findLatestContributionOrder(contributionId, userId, paidOnly = false) {
  return prisma.contributionOrder.findFirst({
    where: { contributionId, userId, ...(paidOnly ? { isPaid: true } : {}) },
    orderBy: { createdAt: "desc" },
  });
}

export function recordContributionDownload(contribution, order, userId) {
  return prisma.$transaction([
    prisma.contributionDownload.create({ data: {
      contributionId: contribution.id, userId, amountPaid: order.amount,
      contributorEarning: order.contributorEarning, paymentMethod: order.paymentMethod, orderId: order.id,
    } }),
    prisma.contribution.update({ where: { id: contribution.id }, data: { downloads: { increment: 1 } } }),
  ]);
}

export function attachContributionCheckout(orderId, checkoutRequestId, mpesaPhone) {
  return prisma.contributionOrder.update({ where: { id: orderId }, data: { checkoutRequestId, mpesaPhone } });
}
