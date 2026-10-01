import prisma from "@/lib/prisma";

export function findLatestFundraisingKyc(userId) {
  return prisma.kycSubmission.findFirst({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: { id: true, status: true, phoneVerifiedAt: true, phoneManuallyVerifiedAt: true, idNumberLastFour: true, reviewNote: true, createdAt: true, updatedAt: true },
  });
}

export function createFundraisingKycSubmission(data) {
  return prisma.kycSubmission.create({ data, select: { id: true, userId: true, status: true, phoneVerifiedAt: true, phoneManuallyVerifiedAt: true, idNumberLastFour: true, createdAt: true } });
}

export function findFundraisingKycSubmissionForAdmin(id) {
  return prisma.kycSubmission.findUnique({
    where: { id },
    select: {
      id: true,
      userId: true,
      status: true,
      idNumberLastFour: true,
      phoneNumberEncrypted: true,
      phoneVerifiedAt: true,
      phoneManuallyVerifiedAt: true,
      idDocumentStorageKey: true,
      selfieStorageKey: true,
      beneficiaryProofStorageKey: true,
      reviewNote: true,
      createdAt: true,
      updatedAt: true,
      user: { select: { id: true, name: true, email: true } },
    },
  });
}

export function listFundraisingKycQueue(status = "pending") {
  return prisma.kycSubmission.findMany({
    where: status ? { status } : { status: { in: ["pending", "needs_more_info"] } },
    orderBy: [{ status: "asc" }, { createdAt: "asc" }],
    take: 100,
    select: {
      id: true,
      userId: true,
      status: true,
      idNumberLastFour: true,
      phoneNumberEncrypted: true,
      phoneVerifiedAt: true,
      phoneManuallyVerifiedAt: true,
      reviewNote: true,
      createdAt: true,
      user: { select: { name: true, email: true } },
    },
  });
}

export async function updateFundraisingKycStatus(id, allowedStatuses, data) {
  const result = await prisma.kycSubmission.updateMany({
    where: { id, status: { in: allowedStatuses } },
    data: { ...data, reviewedAt: new Date() },
  });
  if (result.count !== 1) return null;
  return prisma.kycSubmission.findUnique({ where: { id }, select: { id: true, userId: true, status: true, reviewedById: true, reviewNote: true, reviewedAt: true, phoneManuallyVerifiedAt: true, phoneManuallyVerifiedById: true } });
}

export function findApprovedKycForPayout(userId) {
  return prisma.kycSubmission.findFirst({
    where: { userId, status: "approved", OR: [{ phoneVerifiedAt: { not: null } }, { phoneManuallyVerifiedAt: { not: null } }] },
    orderBy: { reviewedAt: "desc" },
    select: { id: true, userId: true, status: true },
  });
}

export function findCampaignForPayout(campaignId, ownerId) {
  return prisma.campaign.findFirst({
    where: { id: campaignId, ownerId, status: { in: ["active", "completed"] } },
    select: { id: true, ownerId: true, beneficiaryId: true, status: true },
  });
}

export function createFundraisingPayoutRequest(data) {
  return prisma.payoutRequest.create({
    data,
    select: { id: true, campaignId: true, requesterId: true, requestedAmountCents: true, status: true, createdAt: true },
  });
}

export function createFundraisingPayoutIfKycApproved(data) {
  return prisma.$transaction(async (tx) => {
    const approvedKyc = await tx.kycSubmission.findFirst({
      where: { userId: data.recipientId, status: "approved", OR: [{ phoneVerifiedAt: { not: null } }, { phoneManuallyVerifiedAt: { not: null } }] },
      select: { id: true },
    });
    if (!approvedKyc) throw new Error("FUNDRAISING_KYC_REQUIRED_FOR_PAYOUT");
    return tx.payout.create({ data });
  });
}

export async function getAvailableFundraisingPayoutCents(campaignId) {
  const [confirmed, payouts, pendingRequests] = await Promise.all([
    prisma.donation.aggregate({ where: { campaignId, status: "confirmed" }, _sum: { beneficiaryAmountCents: true } }),
    prisma.payout.aggregate({ where: { campaignId, status: { in: ["PENDING", "PROCESSING", "COMPLETED"] } }, _sum: { amountCents: true } }),
    prisma.payoutRequest.aggregate({ where: { campaignId, status: { in: ["pending", "approved"] }, payouts: { none: {} } }, _sum: { requestedAmountCents: true } }),
  ]);
  return (confirmed._sum.beneficiaryAmountCents ?? 0n) - (payouts._sum.amountCents ?? 0n) - (pendingRequests._sum.requestedAmountCents ?? 0n);
}