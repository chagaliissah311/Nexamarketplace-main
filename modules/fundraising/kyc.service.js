import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { normalizeKenyanMpesaPhone } from "@/lib/mpesaStkPush";
import redis from "@/lib/redisClient";
import { sendKycPhoneVerificationCode } from "@/lib/kycSms";
import { verifyKycUpload } from "@/lib/kycStorage";
import { decryptKycValue, encryptKycValue } from "./kyc-crypto.js";
import { appendFundraisingAuditLog } from "./fundraising.service.js";
import {
  createFundraisingKycSubmission,
  findApprovedKycForPayout,
  findCampaignForPayout,
  findFundraisingKycSubmissionForAdmin,
  findLatestFundraisingKyc,
  getAvailableFundraisingPayoutCents,
  listFundraisingKycQueue,
  updateFundraisingKycStatus,
  createFundraisingPayoutRequest,
  createFundraisingPayoutIfKycApproved,
} from "./kyc.repository.js";
import { findFundraisingCampaignBySlugForOwner } from "./fundraising.repository.js";

const OTP_TTL_SECONDS = 600;
const VERIFIED_PHONE_TTL_SECONDS = 900;
const MAX_OTP_ATTEMPTS = 5;
const fileKinds = ["id_document", "selfie", "beneficiary_proof"];

function otpSecret() {
  const secret = process.env.KYC_OTP_SECRET?.trim();
  if (!secret) throw new Error("KYC_OTP_SECRET is required for phone verification");
  return secret;
}

function phoneHash(phone) {
  return createHash("sha256").update(phone).digest("hex");
}

function otpKey(userId, phone) {
  return `fundraising:kyc:otp:${userId}:${phoneHash(phone)}`;
}

function verifiedPhoneKey(userId, phone) {
  return `fundraising:kyc:verified:${userId}:${phoneHash(phone)}`;
}

function hashOtp(userId, phone, code) {
  return createHmac("sha256", otpSecret()).update(`${userId}:${phone}:${code}`).digest("hex");
}

function safeJson(value) {
  try { return JSON.parse(value); } catch { return null; }
}

export function normalizeKycPhone(phone) {
  return normalizeKenyanMpesaPhone(phone);
}

export async function sendFundraisingKycPhoneCode(userId, rawPhone) {
  const phone = normalizeKycPhone(rawPhone);
  const code = String(randomInt(100_000, 1_000_000));
  const key = otpKey(userId, phone);
  await redis.setex(key, OTP_TTL_SECONDS, JSON.stringify({ hash: hashOtp(userId, phone, code), attempts: 0 }));
  try {
    const delivery = await sendKycPhoneVerificationCode(phone, code);
    return {
      phoneLastFour: phone.slice(-4),
      expiresInSeconds: OTP_TTL_SECONDS,
      ...(delivery?.provider === "dev-stub" || delivery?.provider === "onscreen" ? { debugCode: delivery.debugCode } : {}),
    };
  } catch (error) {
    await redis.del(key);
    throw error;
  }
}

export async function verifyFundraisingKycPhoneCode(userId, rawPhone, submittedCode) {
  const phone = normalizeKycPhone(rawPhone);
  if (!/^\d{6}$/.test(String(submittedCode || ""))) throw new Error("INVALID_KYC_OTP");
  const key = otpKey(userId, phone);
  const challenge = safeJson(await redis.get(key));
  if (!challenge || challenge.attempts >= MAX_OTP_ATTEMPTS) {
    await redis.del(key);
    throw new Error("KYC_OTP_EXPIRED");
  }

  const expected = Buffer.from(challenge.hash, "hex");
  const actual = Buffer.from(hashOtp(userId, phone, String(submittedCode)), "hex");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    challenge.attempts += 1;
    await redis.setex(key, OTP_TTL_SECONDS, JSON.stringify(challenge));
    throw new Error(challenge.attempts >= MAX_OTP_ATTEMPTS ? "KYC_OTP_ATTEMPTS_EXCEEDED" : "INVALID_KYC_OTP");
  }

  await redis.setex(verifiedPhoneKey(userId, phone), VERIFIED_PHONE_TTL_SECONDS, "verified");
  await redis.del(key);
  return { phoneLastFour: phone.slice(-4), verifiedForSeconds: VERIFIED_PHONE_TTL_SECONDS };
}

export async function getCreatorFundraisingKyc(userId) {
  return findLatestFundraisingKyc(userId);
}

export async function submitCreatorFundraisingKyc(userId, input) {
  const idNumber = String(input.idNumber || "").replace(/[\s-]/g, "");
  if (!/^\d{6,12}$/.test(idNumber)) throw new Error("INVALID_NATIONAL_ID_NUMBER");
  const phone = normalizeKycPhone(input.phone);

  const fileKeys = {};
  for (const kind of fileKinds) {
    const key = String(input.files?.[kind] || "");
    if (!key) throw new Error(`KYC_${kind.toUpperCase()}_REQUIRED`);
    fileKeys[kind] = (await verifyKycUpload(userId, key, kind)).storageKey;
  }

  const previous = await findLatestFundraisingKyc(userId);
  if (previous?.status === "pending") throw new Error("KYC_ALREADY_PENDING");
  if (previous?.status === "approved") throw new Error("KYC_ALREADY_APPROVED");

  const submission = await createFundraisingKycSubmission({
    userId,
    status: "pending",
    idNumberEncrypted: encryptKycValue(idNumber),
    idNumberLastFour: idNumber.slice(-4),
    phoneNumberEncrypted: encryptKycValue(phone),
    phoneVerifiedAt: null,
    idDocumentStorageKey: fileKeys.id_document,
    selfieStorageKey: fileKeys.selfie,
    beneficiaryProofStorageKey: fileKeys.beneficiary_proof,
    documentStorageKeys: Object.values(fileKeys),
  });
  await appendFundraisingAuditLog({
    actorId: userId,
    action: "KYC_SUBMITTED",
    entity: { type: "KYC_SUBMISSION", id: submission.id },
    after: { status: "pending", phoneVerified: false, idNumberLastFour: submission.idNumberLastFour },
  });
  return submission;
}

export async function getFundraisingKycReviewQueue(status) {
  const normalized = ["pending", "needs_more_info", "approved", "rejected"].includes(status) ? status : "pending";
  const rows = await listFundraisingKycQueue(normalized);
  return rows.map(({ user, phoneNumberEncrypted, ...row }) => ({
    ...row,
    phoneNumber: phoneNumberEncrypted ? decryptKycValue(phoneNumberEncrypted) : null,
    applicant: user,
  }));
}

export async function reviewFundraisingKyc(actorId, input) {
  const allowedStatuses = ["approved", "rejected", "needs_more_info"];
  const nextStatus = String(input.status || "");
  const reviewNote = String(input.reviewNote || "").trim().slice(0, 1000);
  if (!input.submissionId || !allowedStatuses.includes(nextStatus)) throw new Error("INVALID_KYC_REVIEW");
  if (nextStatus !== "approved" && reviewNote.length < 5) throw new Error("KYC_REVIEW_NOTE_REQUIRED");

  const before = await findFundraisingKycSubmissionForAdmin(input.submissionId);
  if (!before) return null;
  if (!["pending", "needs_more_info"].includes(before.status)) throw new Error("KYC_STATUS_NOT_REVIEWABLE");
  const confirmPhoneManually = nextStatus === "approved" && input.phoneManuallyVerified === true && !before.phoneVerifiedAt;
  if (nextStatus === "approved" && !before.phoneVerifiedAt && !before.phoneManuallyVerifiedAt && !confirmPhoneManually) {
    throw new Error("KYC_PHONE_REVIEW_REQUIRED");
  }
  if (nextStatus === "approved" && ![before.idDocumentStorageKey, before.selfieStorageKey, before.beneficiaryProofStorageKey].every(Boolean)) {
    throw new Error("KYC_DOCUMENTS_INCOMPLETE");
  }

  const updated = await updateFundraisingKycStatus(input.submissionId, [before.status], {
    status: nextStatus,
    reviewedById: actorId,
    reviewNote: reviewNote || null,
    ...(confirmPhoneManually ? { phoneManuallyVerifiedAt: new Date(), phoneManuallyVerifiedById: actorId } : {}),
  });
  if (!updated) throw new Error("KYC_STATUS_CHANGED");
  await appendFundraisingAuditLog({
    actorId,
    action: `KYC_${nextStatus.toUpperCase()}`,
    entity: { type: "KYC_SUBMISSION", id: updated.id },
    before: { status: before.status },
    after: {
      status: nextStatus,
      reviewNote: reviewNote || null,
      phoneManuallyVerified: Boolean(before.phoneManuallyVerifiedAt || confirmPhoneManually),
    },
  });
  return updated;
}

export async function getFundraisingKycDocument(submissionId, kind) {
  const submission = await findFundraisingKycSubmissionForAdmin(submissionId);
  if (!submission) return null;
  const storageKeys = {
    id_document: submission.idDocumentStorageKey,
    selfie: submission.selfieStorageKey,
    beneficiary_proof: submission.beneficiaryProofStorageKey,
  };
  return fileKinds.includes(kind) ? storageKeys[kind] || null : null;
}

export async function assertCampaignOwnerKycApproved(campaignOwnerId) {
  const verified = await findApprovedKycForPayout(campaignOwnerId);
  if (!verified) throw new Error("FUNDRAISING_KYC_REQUIRED_FOR_PAYOUT");
  return verified;
}

export async function requestFundraisingCampaignPayout(ownerId, campaignId, requestedAmountCents, note = "") {
  if (!Number.isSafeInteger(requestedAmountCents) || requestedAmountCents <= 0) throw new Error("INVALID_PAYOUT_AMOUNT");
  const campaign = await findCampaignForPayout(campaignId, ownerId);
  if (!campaign) throw new Error("CAMPAIGN_NOT_FOUND_OR_NOT_PAYOUT_ELIGIBLE");
  await assertCampaignOwnerKycApproved(campaign.ownerId);
  const availableCents = await getAvailableFundraisingPayoutCents(campaign.id);
  if (BigInt(requestedAmountCents) > availableCents) throw new Error("PAYOUT_AMOUNT_EXCEEDS_AVAILABLE_BALANCE");
  return createFundraisingPayoutRequest({
    campaignId,
    requesterId: ownerId,
    requestedAmountCents: BigInt(requestedAmountCents),
    note: String(note).trim().slice(0, 500) || null,
  });
}

export async function createFundraisingPayoutWithKycCheck(input) {
  await assertCampaignOwnerKycApproved(input.campaignOwnerId);
  const { campaignOwnerId, ...data } = input;
  return createFundraisingPayoutIfKycApproved(data);
}

export async function requestFundraisingCampaignPayoutBySlug(ownerId, slug, requestedAmountCents, note = "") {
  const campaign = await findFundraisingCampaignBySlugForOwner(slug, ownerId);
  if (!campaign) throw new Error("CAMPAIGN_NOT_FOUND_OR_NOT_PAYOUT_ELIGIBLE");
  return requestFundraisingCampaignPayout(ownerId, campaign.id, requestedAmountCents, note);
}