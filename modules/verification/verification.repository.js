import prisma from "@/lib/prisma";

export function findVerificationByUser(userId, options = {}) {
  return prisma.verificationProfile.findUnique({ where: { userId }, ...options });
}
export function findVerification(id, options = {}) {
  return prisma.verificationProfile.findUnique({ where: { id }, ...options });
}
export function findVerificationEligibility(userId) {
  return prisma.user.findUnique({ where: { id: userId }, select: {
    store: { select: { storeType: true } },
    contributorProfiles: { where: { verified: true }, select: { role: true } },
  } });
}
export function upsertVerification(userId, profileType, metadata) {
  return prisma.$transaction(async (tx) => {
  const existing = await tx.verificationProfile.findUnique({ where: { userId }, select: { metadata: true } });
  // A later profile-document submission must not erase the store's identity photos.
  const mergedMetadata = { ...metadata };
  for (const key of ["storeIdentityPhotos", "storeIdentitySubmittedAt"]) {
    if (existing?.metadata?.[key]) mergedMetadata[key] = existing.metadata[key];
  }
  return tx.verificationProfile.upsert({
    where: { userId },
    update: { profileType, identityStatus: "PENDING", metadata: mergedMetadata, verifiedAt: null, reviewedBy: null },
    create: { userId, profileType, metadata: mergedMetadata },
  });
  });
}
export function listVerifications(status) {
  return prisma.verificationProfile.findMany({
    where: status ? { identityStatus: status } : {},
    include: { user: { select: { id: true, name: true, email: true, store: { select: { id: true, name: true, storeType: true } } } }, auditLogs: { orderBy: { createdAt: "desc" }, take: 10 } },
    orderBy: [{ identityStatus: "asc" }, { updatedAt: "desc" }], take: 200,
  });
}
export function reviewVerification(id, existingStatus, input, actorId) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.verificationProfile.update({ where: { id }, data: {
      identityStatus: input.status,
      phoneVerified: input.status === "APPROVED" ? Boolean(input.phoneVerified) : false,
      payoutVerified: input.status === "APPROVED" ? Boolean(input.payoutVerified) : false,
      verifiedAt: input.status === "APPROVED" ? new Date() : null,
      reviewedBy: actorId,
    } });
    await tx.verificationAudit.create({ data: { verificationId: id, actorId, fromStatus: existingStatus, toStatus: input.status, reason: input.reason || null } });
    return updated;
  });
}
