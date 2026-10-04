import { randomUUID } from "node:crypto";
import { z } from "zod";
import { decryptKycValue } from "./kyc-crypto.js";
import { normalizeKenyanMpesaPhone } from "@/lib/mpesaStkPush";
import { submitFundraisingB2c, validateFundraisingB2cConfig, queryFundraisingB2c } from "@/lib/fundraisingTransfers";
import { financeTransaction, lockCampaign, availableCampaignCents, findTransfer, listFinanceQueue, listOwnerCampaigns } from "./finance.repository.js";
import { trustAudit } from "./trust.repository.js";
import { getFundraisingRefundAmount } from "./refund-policy.js";

export { listFinanceQueue, listOwnerCampaigns };
export async function reconcileFundraisingTransfer(actorId, id) {
  z.string().uuid().parse(id);
  const transfer = await findTransfer(id);
  if (!transfer || transfer.status !== "processing" || transfer.paymentProvider !== "mpesa") throw new Error("TRANSFER_NOT_PROCESSING");
  await queryFundraisingB2c(id);
  await financeTransaction((tx) => trustAudit(tx, actorId, transfer.payout?.campaignId || transfer.donation.campaignId, "TRANSFER", id, "TRANSFER_STATUS_REQUESTED", null, { status: "processing" }));
  return { id, status: "processing", message: "Provider status requested; awaiting authenticated callback" };
}
const payoutInput = z.object({ requestedAmountCents: z.number().int().safe().positive().multipleOf(100), note: z.string().trim().max(500).default("") }).strict();
const reviewInput = z.object({ requestId: z.string().min(1), decision: z.enum(["approve", "reject"]), note: z.string().trim().min(5).max(1000) }).strict();

async function approvedCreatorKyc(tx, ownerId) {
  const kyc = await tx.kycSubmission.findFirst({ where: { userId: ownerId }, orderBy: { createdAt: "desc" } });
  const phoneVerified = kyc?.phoneVerifiedAt || (kyc?.phoneManuallyVerifiedAt && kyc?.phoneManuallyVerifiedById);
  if (kyc?.status !== "approved" || !phoneVerified || !kyc.phoneNumberEncrypted) throw new Error("FUNDRAISING_KYC_REQUIRED_FOR_PAYOUT");
  return kyc;
}

export async function requestCreatorPayout(ownerId, slug, input) {
  const parsed = payoutInput.parse(input);
  return financeTransaction(async (tx) => {
    const campaign = await tx.campaign.findFirst({ where: { slug, ownerId } });
    if (!campaign) throw new Error("CAMPAIGN_NOT_FOUND");
    await lockCampaign(tx, campaign.id);
    const current = await tx.campaign.findUnique({ where: { id: campaign.id } });
    if (!["active", "completed"].includes(current.status)) throw new Error("CAMPAIGN_NOT_PAYOUT_ELIGIBLE");
    await approvedCreatorKyc(tx, ownerId);
    const amount = BigInt(parsed.requestedAmountCents);
    if (amount > await availableCampaignCents(tx, campaign.id)) throw new Error("PAYOUT_AMOUNT_EXCEEDS_AVAILABLE_BALANCE");
    const request = await tx.payoutRequest.create({ data: { campaignId: campaign.id, requesterId: ownerId, requestedAmountCents: amount, note: parsed.note } });
    await trustAudit(tx, ownerId, campaign.id, "PAYOUT_REQUEST", request.id, "PAYOUT_REQUESTED", null, { amountCents: amount.toString() });
    return request;
  });
}

export async function reviewCreatorPayout(actorId, input) {
  const parsed = reviewInput.parse(input);
  if (parsed.decision === "approve") validateFundraisingB2cConfig();
  return financeTransaction(async (tx) => {
    const initial = await tx.payoutRequest.findUnique({ where: { id: parsed.requestId } });
    if (!initial) throw new Error("PAYOUT_REQUEST_NOT_FOUND");
    await lockCampaign(tx, initial.campaignId);
    const request = await tx.payoutRequest.findUnique({ where: { id: initial.id } });
    if (request.status !== "pending") throw new Error("PAYOUT_ALREADY_REVIEWED");
    if (request.requesterId === actorId) throw new Error("PAYOUT_SELF_APPROVAL_FORBIDDEN");
    let transfer = null;
    if (parsed.decision === "approve") {
      const campaign = await tx.campaign.findUnique({ where: { id: request.campaignId } });
      if (!["active", "completed"].includes(campaign.status)) throw new Error("CAMPAIGN_NOT_PAYOUT_ELIGIBLE");
      const kyc = await approvedCreatorKyc(tx, campaign.ownerId);
      normalizeKenyanMpesaPhone(decryptKycValue(kyc.phoneNumberEncrypted));
      if (request.requestedAmountCents > await availableCampaignCents(tx, campaign.id, request.id)) throw new Error("PAYOUT_AMOUNT_EXCEEDS_AVAILABLE_BALANCE");
      const payout = await tx.payout.create({ data: { campaignId: campaign.id, payoutRequestId: request.id, recipientId: campaign.ownerId,
        amountCents: request.requestedAmountCents, paymentProvider: "mpesa", status: "PENDING" } });
      transfer = await tx.fundraisingTransfer.create({ data: { id: randomUUID(), kind: "payout", payoutId: payout.id,
        amountCents: request.requestedAmountCents, reservedCents: request.requestedAmountCents,
        recipientEncrypted: kyc.phoneNumberEncrypted, paymentProvider: "mpesa" } });
    }
    const status = parsed.decision === "approve" ? "approved" : "rejected";
    await tx.payoutRequest.update({ where: { id: request.id }, data: { status, reviewedById: actorId, reviewNote: parsed.note, reviewedAt: new Date() } });
    await trustAudit(tx, actorId, request.campaignId, "PAYOUT_REQUEST", request.id, "PAYOUT_REVIEWED", { status: "pending" }, { status, note: parsed.note, transferId: transfer?.id || null });
    return { id: request.id, status, transferId: transfer?.id || null };
  });
}

export async function executeCreatorPayout(actorId, transferId) {
  z.string().uuid().parse(transferId);
  validateFundraisingB2cConfig();
  const initial = await findTransfer(transferId);
  if (!initial || initial.kind !== "payout") throw new Error("PAYOUT_NOT_FOUND");
  const phone = normalizeKenyanMpesaPhone(decryptKycValue(initial.recipientEncrypted));
  const claimed = await financeTransaction(async (tx) => {
    await lockCampaign(tx, initial.payout.campaignId);
    const campaign = await tx.campaign.findUnique({ where: { id: initial.payout.campaignId } });
    if (!["active", "completed"].includes(campaign.status)) throw new Error("CAMPAIGN_NOT_PAYOUT_ELIGIBLE");
    const kyc = await approvedCreatorKyc(tx, initial.payout.recipientId);
    if (normalizeKenyanMpesaPhone(decryptKycValue(kyc.phoneNumberEncrypted)) !== phone) throw new Error("PAYOUT_KYC_PHONE_CHANGED");
    const result = await tx.fundraisingTransfer.updateMany({ where: { id: transferId, status: "pending" }, data: { status: "processing" } });
    if (!result.count) return false;
    if (await availableCampaignCents(tx, campaign.id) < 0n) throw new Error("PAYOUT_FUNDS_FROZEN_BY_DISPUTE");
    await tx.payout.update({ where: { id: initial.payoutId }, data: { status: "PROCESSING" } });
    await trustAudit(tx, actorId, initial.payout.campaignId, "TRANSFER", transferId, "PAYOUT_DISPATCHED", { status: "pending" }, { status: "processing" });
    return true;
  });
  if (!claimed) return { id: transferId, status: (await findTransfer(transferId)).status, reused: true };
  try {
    const response = await submitFundraisingB2c({ id: transferId, phone, amountCents: initial.amountCents });
    await financeTransaction((tx) => tx.fundraisingTransfer.update({ where: { id: transferId }, data: { providerConversationId: response.ConversationID } }));
  } catch {
    // An ambiguous network outcome must never trigger a second disbursement.
    await financeTransaction(async (tx) => {
      await tx.fundraisingTransfer.updateMany({ where: { id: transferId, status: "processing" }, data: { failureCode: "PROVIDER_OUTCOME_UNKNOWN" } });
      await trustAudit(tx, actorId, initial.payout.campaignId, "TRANSFER", transferId, "PAYOUT_REQUIRES_RECONCILIATION", null, { status: "processing" });
    });
  }
  return { id: transferId, status: (await findTransfer(transferId)).status };
}

export async function executeFundraisingRefund(actorId, transferId) {
  z.string().uuid().parse(transferId);
  validateFundraisingB2cConfig();
  const initial = await findTransfer(transferId);
  if (!initial || initial.kind !== "refund" || !initial.donation) throw new Error("REFUND_NOT_FOUND");
  if (initial.amountCents !== getFundraisingRefundAmount(initial.donation)) throw new Error("REFUND_POLICY_CHANGED_REVIEW_REQUIRED");
  const phone = normalizeKenyanMpesaPhone(decryptKycValue(initial.recipientEncrypted));
  const claimed = await financeTransaction(async (tx) => {
    await lockCampaign(tx, initial.donation.campaignId);
    const donation = await tx.donation.findUnique({ where: { id: initial.donationId }, include: { dispute: true } });
    if (donation?.status !== "confirmed" || donation.dispute?.status !== "refund_pending") throw new Error("REFUND_NOT_PENDING");
    const result = await tx.fundraisingTransfer.updateMany({ where: { id: transferId, kind: "refund", status: "pending" }, data: { status: "processing" } });
    if (!result.count) return false;
    await trustAudit(tx, actorId, donation.campaignId, "TRANSFER", transferId, "REFUND_DISPATCHED", { status: "pending" }, { status: "processing" });
    return true;
  });
  if (!claimed) return { id: transferId, status: (await findTransfer(transferId)).status, reused: true };
  try {
    const response = await submitFundraisingB2c({ id: transferId, phone, amountCents: initial.amountCents });
    await financeTransaction((tx) => tx.fundraisingTransfer.update({ where: { id: transferId }, data: { providerConversationId: response.ConversationID } }));
  } catch {
    await financeTransaction(async (tx) => {
      await tx.fundraisingTransfer.updateMany({ where: { id: transferId, status: "processing" }, data: { failureCode: "PROVIDER_OUTCOME_UNKNOWN" } });
      await trustAudit(tx, actorId, initial.donation.campaignId, "TRANSFER", transferId, "REFUND_REQUIRES_RECONCILIATION", null, { status: "processing" });
    });
  }
  return { id: transferId, status: (await findTransfer(transferId)).status };
}
