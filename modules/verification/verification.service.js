import { findVerification, findVerificationByUser, findVerificationEligibility, listVerifications, reviewVerification, upsertVerification } from "./verification.repository.js";

export const VERIFICATION_STATUSES = ["PENDING", "APPROVED", "REJECTED"];

export async function getVerificationEligibility(userId) {
  const user = await findVerificationEligibility(userId);
  const allowedTypes = new Set();
  if (user?.store?.storeType === "RENTALS") allowedTypes.add("LANDLORD");
  else if (user?.store) ["VENDOR", "ENTERTAINER", "ORGANIZER"].forEach((type) => allowedTypes.add(type));
  for (const profile of user?.contributorProfiles || []) {
    if (["LECTURER", "CLASS_REP", "TUTOR"].includes(profile.role)) allowedTypes.add(profile.role);
  }
  return { eligible: allowedTypes.size > 0, allowedTypes: [...allowedTypes] };
}

export function getUserVerification(userId) {
  return findVerificationByUser(userId, { include: { auditLogs: { orderBy: { createdAt: "desc" }, take: 1, select: { toStatus: true, reason: true, createdAt: true } } } });
}

export async function submitVerification(userId, input) {
  const profileType = String(input.profileType || "").toUpperCase();
  const eligibility = await getVerificationEligibility(userId);
  if (!eligibility.eligible) throw new Error("Verification is only available to store owners and approved contributors");
  if (!eligibility.allowedTypes.includes(profileType)) throw new Error("This verification type is not available for your publishing account");
  const existing = await findVerificationByUser(userId, { select: { identityStatus: true } });
  if (existing?.identityStatus === "APPROVED") throw new Error("This publishing account is already verified");
  if (existing?.identityStatus === "PENDING") throw new Error("Your verification is already awaiting review");
  return upsertVerification(userId, profileType, input.metadata);
}

export function getVerifications(status) {
  return listVerifications(VERIFICATION_STATUSES.includes(status) ? status : undefined);
}

export async function moderateVerification(input, actorId) {
  const status = String(input.status || "").toUpperCase();
  const reason = String(input.reason || "").trim().slice(0, 500);
  if (!input.id || !VERIFICATION_STATUSES.includes(status)) throw new Error("Valid verification and status are required");
  if (status === "REJECTED" && !reason) throw new Error("A rejection reason is required");
  const existing = await findVerification(input.id);
  if (!existing) return null;
  return reviewVerification(input.id, existing.identityStatus, { ...input, status, reason }, actorId);
}

export async function getVerificationDocumentPath(id, kind) {
  const verification = await findVerification(id, { select: { metadata: true } });
  if (kind) {
    if (!["face", "front", "back"].includes(kind)) return "";
    return String(verification?.metadata?.storeIdentityPhotos?.[kind]?.filePath || "");
  }
  return String(verification?.metadata?.documentFilePath || "");
}
