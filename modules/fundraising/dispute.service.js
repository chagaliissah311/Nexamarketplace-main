import { randomUUID } from "node:crypto";
import { z } from "zod";
import { financeTransaction, lockCampaign, listDisputes, availableCampaignCents } from "./finance.repository.js";
import { getFundraisingRefundAmount } from "./refund-policy.js";
import { trustAudit } from "./trust.repository.js";
import { assertCampaignStatusTransition } from "./campaign-state.js";
import { assertFundraisingDisputeTransition } from "./dispute-state.js";
import { encryptKycValue } from "./kyc-crypto.js";
import { normalizeKenyanMpesaPhone } from "@/lib/mpesaStkPush";
import { validateFundraisingB2cConfig } from "@/lib/fundraisingTransfers";
import { assertDonationStatusTransition } from "./donation-state.js";

export { listDisputes };
const reasonSchema = z.string().trim().min(10).max(2000);
export function openFundraisingDispute(actorId, input, isAdmin = false) {
  const parsed = z.object({ donationId: z.string().min(1), reason: reasonSchema }).strict().parse(input);
  return financeTransaction(async (tx) => {
    const donation = await tx.donation.findFirst({ where: { id: parsed.donationId, ...(isAdmin ? {} : { donorId: actorId }) } });
    if (!donation) throw new Error("DONATION_NOT_FOUND");
    await lockCampaign(tx, donation.campaignId);
    const current = await tx.donation.findUnique({ where: { id: donation.id } });
    if (current.status !== "confirmed") throw new Error("DISPUTE_REQUIRES_CONFIRMED_DONATION");
    const existing = await tx.fundraisingDispute.findUnique({ where: { donationId: donation.id } });
    if (existing) return existing;
    assertFundraisingDisputeTransition(null, "open");
    const dispute = await tx.fundraisingDispute.create({ data: { id: randomUUID(), donationId: donation.id, openedById: actorId, reason: parsed.reason } });
    await trustAudit(tx, actorId, donation.campaignId, "DISPUTE", dispute.id, "DISPUTE_OPENED", null, { donationId: donation.id, reason: parsed.reason });
    return dispute;
  });
}

export function closeFundraisingDispute(actorId, input, isAdmin = false) {
  const parsed = z.object({ disputeId: z.string().min(1), note: reasonSchema }).strict().parse(input);
  return financeTransaction(async (tx) => {
    const dispute = await tx.fundraisingDispute.findFirst({ where: { id: parsed.disputeId, ...(isAdmin ? {} : { donation: { donorId: actorId } }) }, include: { donation: true } });
    if (!dispute) throw new Error("DISPUTE_NOT_FOUND");
    await lockCampaign(tx, dispute.donation.campaignId);
    const status = isAdmin ? "rejected" : "cancelled";
    assertFundraisingDisputeTransition(dispute.status, status);
    const updated = await tx.fundraisingDispute.updateMany({ where: { id: dispute.id, status: "open" }, data: { status, resolutionNote: parsed.note, resolvedById: actorId, resolvedAt: new Date() } });
    if (!updated.count) throw new Error("DISPUTE_ALREADY_RESOLVED");
    await trustAudit(tx, actorId, dispute.donation.campaignId, "DISPUTE", dispute.id, "DISPUTE_CLOSED", { status: "open" }, { status, note: parsed.note });
    return { id: dispute.id, status };
  });
}

const disputeReviewInput = z.discriminatedUnion("decision", [
  z.object({ disputeId: z.string().min(1), decision: z.literal("reject"), note: reasonSchema }).strict(),
  z.object({ disputeId: z.string().min(1), decision: z.literal("refund"), note: reasonSchema, recipientPhone: z.string().trim().min(1) }).strict(),
  z.object({ disputeId: z.string().min(1), decision: z.literal("refund_manual"), note: reasonSchema, providerReference: z.string().trim().min(3).max(128) }).strict(),
]);

export async function reviewFundraisingDispute(actorId, input) {
  const parsed = disputeReviewInput.parse(input);
  if (parsed.decision === "refund") validateFundraisingB2cConfig();
  const phone = parsed.decision === "refund" ? normalizeKenyanMpesaPhone(parsed.recipientPhone) : null;
  return financeTransaction(async (tx) => {
    const initial = await tx.fundraisingDispute.findUnique({ where: { id: parsed.disputeId }, include: { donation: true } });
    if (!initial) throw new Error("DISPUTE_NOT_FOUND");
    await lockCampaign(tx, initial.donation.campaignId);
    const dispute = await tx.fundraisingDispute.findUnique({ where: { id: initial.id }, include: { donation: true } });
    const allowedStatuses = parsed.decision === "refund_manual" ? ["open", "refund_pending"] : ["open"];
    if (!allowedStatuses.includes(dispute.status)) throw new Error("DISPUTE_ALREADY_RESOLVED");
    if (dispute.donation.status !== "confirmed") throw new Error("DISPUTE_REQUIRES_CONFIRMED_DONATION");

    if (parsed.decision === "refund") {
      const refundAmount = getFundraisingRefundAmount(dispute.donation);
      if (refundAmount % 100n !== 0n) throw new Error("MPESA_REQUIRES_WHOLE_SHILLINGS");
      if (await availableCampaignCents(tx, dispute.donation.campaignId) < 0n) throw new Error("REFUND_FUNDS_ALREADY_PAID_OUT");
      if (dispute.donation.paymentProvider !== "mpesa") throw new Error("MANUAL_REFUND_REQUIRED_FOR_PROVIDER");
      assertFundraisingDisputeTransition(dispute.status, "refund_pending");
      const transfer = await tx.fundraisingTransfer.create({ data: {
        id: randomUUID(), kind: "refund", donationId: dispute.donationId,
        amountCents: refundAmount,
        reservedCents: dispute.donation.beneficiaryAmountCents ?? dispute.donation.amountCents,
        paymentProvider: "mpesa", recipientEncrypted: encryptKycValue(phone),
      } });
      const updated = await tx.fundraisingDispute.updateMany({ where: { id: dispute.id, status: "open" }, data: { status: "refund_pending", resolutionNote: parsed.note, resolvedById: actorId } });
      if (!updated.count) throw new Error("DISPUTE_ALREADY_RESOLVED");
      await trustAudit(tx, actorId, dispute.donation.campaignId, "DISPUTE", dispute.id, "REFUND_REQUESTED", { status: "open" }, { status: "refund_pending", transferId: transfer.id, note: parsed.note });
      return { id: dispute.id, status: "refund_pending", transferId: transfer.id };
    }

    if (parsed.decision === "refund_manual") {
      getFundraisingRefundAmount(dispute.donation);
      if (await availableCampaignCents(tx, dispute.donation.campaignId) < 0n) throw new Error("REFUND_FUNDS_ALREADY_PAID_OUT");
      const now = new Date();
      const priorTransfer = await tx.fundraisingTransfer.findUnique({ where: { donationId: dispute.donationId } });
      if (priorTransfer && ["pending", "processing"].includes(priorTransfer.status)) throw new Error("REFUND_TRANSFER_STILL_PENDING");
      assertFundraisingDisputeTransition(dispute.status, "refunded");
      assertDonationStatusTransition(dispute.donation.status, "refunded");
      await tx.donation.update({ where: { id: dispute.donationId }, data: { status: "refunded", refundedAt: now } });
      const updated = await tx.fundraisingDispute.updateMany({ where: { id: dispute.id, status: { in: ["open", "refund_pending"] } }, data: { status: "refunded", resolutionNote: `${parsed.note} Provider reference: ${parsed.providerReference}`, resolvedById: actorId, resolvedAt: now } });
      if (!updated.count) throw new Error("DISPUTE_ALREADY_RESOLVED");
      if (priorTransfer?.status === "failed") await tx.fundraisingTransfer.update({ where: { id: priorTransfer.id }, data: { status: "succeeded", providerReceipt: parsed.providerReference, reservedCents: 0n, completedAt: now } });
      await trustAudit(tx, actorId, dispute.donation.campaignId, "DISPUTE", dispute.id, "MANUAL_REFUND_RECORDED", { status: dispute.status }, { status: "refunded", providerReference: parsed.providerReference, note: parsed.note });
      return { id: dispute.id, status: "refunded" };
    }

    assertFundraisingDisputeTransition(dispute.status, "rejected");
    const now = new Date();
    const updated = await tx.fundraisingDispute.updateMany({ where: { id: dispute.id, status: "open" }, data: { status: "rejected", resolutionNote: parsed.note, resolvedById: actorId, resolvedAt: now } });
    if (!updated.count) throw new Error("DISPUTE_ALREADY_RESOLVED");
    await trustAudit(tx, actorId, dispute.donation.campaignId, "DISPUTE", dispute.id, "DISPUTE_REJECTED", { status: "open" }, { status: "rejected", note: parsed.note });
    return { id: dispute.id, status: "rejected" };
  });
}

export function changeFundraisingCampaignStatus(actorId, slug, input, isAdmin = false) {
  const parsed = z.object({ status: z.enum(isAdmin ? ["paused", "active", "cancelled"] : ["cancelled"]), reason: reasonSchema }).strict().parse(input);
  return financeTransaction(async (tx) => {
    const initial = await tx.campaign.findFirst({ where: { slug, ...(isAdmin ? {} : { ownerId: actorId }) } });
    if (!initial) throw new Error("CAMPAIGN_NOT_FOUND");
    await lockCampaign(tx, initial.id);
    const campaign = await tx.campaign.findUnique({ where: { id: initial.id } });
    assertCampaignStatusTransition(campaign.status, parsed.status);
    await tx.campaign.update({ where: { id: campaign.id }, data: { status: parsed.status } });
    if (parsed.status === "cancelled") {
      await tx.recurringDonation.updateMany({ where: { campaignId: campaign.id, status: { in: ["active", "paused"] } }, data: { status: "cancelled", cancelledAt: new Date() } });
      // Cancel unsent payouts; money already sent remains reserved until its result.
      const unsent = await tx.fundraisingTransfer.findMany({ where: { kind: "payout", status: "pending", payout: { campaignId: campaign.id } }, select: { id: true, payoutId: true } });
      for (const transfer of unsent) {
        await tx.fundraisingTransfer.update({ where: { id: transfer.id }, data: { status: "failed", failureCode: "CAMPAIGN_CANCELLED", completedAt: new Date() } });
        await tx.payout.update({ where: { id: transfer.payoutId }, data: { status: "FAILED", failureReason: "CAMPAIGN_CANCELLED" } });
      }
      await tx.payoutRequest.updateMany({ where: { campaignId: campaign.id, status: "pending" }, data: { status: "cancelled" } });
    }
    let queuedRefundCount = 0;
    if (parsed.status === "cancelled") {
      const donations = await tx.donation.findMany({ where: { campaignId: campaign.id, status: "confirmed" }, select: { id: true } });
      const donationIds = donations.map(({ id }) => id);
      if (donationIds.length) {
        const existing = await tx.fundraisingDispute.findMany({ where: { donationId: { in: donationIds } }, select: { id: true, donationId: true, status: true } });
        const existingByDonation = new Map(existing.map((dispute) => [dispute.donationId, dispute]));
        const cancellationReason = `Campaign cancelled: ${parsed.reason}`.slice(0, 2000);
        const created = [];
        const reopened = [];
        for (const donationId of donationIds) {
          const dispute = existingByDonation.get(donationId);
          if (!dispute) {
            assertFundraisingDisputeTransition(null, "open");
            created.push({ id: randomUUID(), donationId, openedById: actorId, reason: cancellationReason });
          } else if (["rejected", "cancelled"].includes(dispute.status)) {
            assertFundraisingDisputeTransition(dispute.status, "open", "campaign_cancelled");
            reopened.push(dispute);
          }
        }
        if (created.length) await tx.fundraisingDispute.createMany({ data: created });
        if (reopened.length) {
          await tx.fundraisingDispute.updateMany({ where: { id: { in: reopened.map(({ id }) => id) }, status: { in: ["rejected", "cancelled"] } },
            data: { status: "open", reason: cancellationReason, resolutionNote: null, resolvedById: null, resolvedAt: null } });
        }
        const auditRows = [
          ...created.map((dispute) => ({ userId: actorId, campaignId: campaign.id, entityType: "FUNDRAISING_DISPUTE", entityId: dispute.id,
            action: "DISPUTE_OPENED_FOR_CAMPAIGN_CANCELLATION", details: { actorType: "USER", before: null, after: { status: "open", donationId: dispute.donationId, reason: cancellationReason } } })),
          ...reopened.map((dispute) => ({ userId: actorId, campaignId: campaign.id, entityType: "FUNDRAISING_DISPUTE", entityId: dispute.id,
            action: "DISPUTE_REOPENED_FOR_CAMPAIGN_CANCELLATION", details: { actorType: "USER", before: { status: dispute.status }, after: { status: "open", donationId: dispute.donationId, reason: cancellationReason } } })),
        ];
        if (auditRows.length) await tx.auditLog.createMany({ data: auditRows });
        queuedRefundCount = donationIds.length;
      }
    }
    await trustAudit(tx, actorId, campaign.id, "CAMPAIGN", campaign.id, "CAMPAIGN_STATUS_CHANGED", { status: campaign.status }, {
      status: parsed.status, reason: parsed.reason, ...(parsed.status === "cancelled" ? { confirmedDonationsQueuedForRefund: queuedRefundCount } : {}),
    });
    return { id: campaign.id, status: parsed.status, ...(parsed.status === "cancelled" ? { confirmedDonationsQueuedForRefund: queuedRefundCount } : {}) };
  });
}
