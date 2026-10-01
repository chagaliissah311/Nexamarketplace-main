import prisma from "@/lib/prisma";
import { trustAudit } from "./trust.repository.js";
import { assertDonationStatusTransition } from "./donation-state.js";
import { assertFundraisingDisputeTransition } from "./dispute-state.js";

export const financeTransaction = (fn) => prisma.$transaction(fn, { timeout: 15_000 });
export async function lockCampaign(tx, id) {
  await tx.$queryRaw`SELECT id FROM "Campaign" WHERE id = ${id} FOR UPDATE`;
}

export async function availableCampaignCents(tx, campaignId, excludeRequestId) {
  const [confirmed, payouts, requests, refunds, disputes] = await Promise.all([
    tx.donation.aggregate({ where: { campaignId, status: "confirmed" }, _sum: { beneficiaryAmountCents: true } }),
    tx.payout.aggregate({ where: { campaignId, status: { in: ["PENDING", "PROCESSING", "COMPLETED"] } }, _sum: { amountCents: true } }),
    tx.payoutRequest.aggregate({ where: { campaignId, ...(excludeRequestId ? { id: { not: excludeRequestId } } : {}), status: { in: ["pending", "approved"] }, payouts: { none: {} } }, _sum: { requestedAmountCents: true } }),
    tx.fundraisingTransfer.aggregate({ where: { kind: "refund", status: { in: ["pending", "processing", "failed"] }, donation: { campaignId } }, _sum: { reservedCents: true } }),
    tx.donation.aggregate({ where: { campaignId, status: "confirmed", dispute: { status: "open" }, refundTransfer: null }, _sum: { beneficiaryAmountCents: true } }),
  ]);
  return (confirmed._sum.beneficiaryAmountCents ?? 0n) - (payouts._sum.amountCents ?? 0n)
    - (requests._sum.requestedAmountCents ?? 0n) - (refunds._sum.reservedCents ?? 0n) - (disputes._sum.beneficiaryAmountCents ?? 0n);
}

export function findTransfer(id) {
  return prisma.fundraisingTransfer.findUnique({ where: { id }, include: { payout: true, donation: true } });
}
export function listFinanceQueue() {
  return prisma.payoutRequest.findMany({ orderBy: { createdAt: "desc" }, take: 100,
    include: { campaign: { select: { title: true } }, payouts: { include: { transfer: { select: { id: true, status: true, failureCode: true } } } } } });
}
export function listDisputes(donorId) {
  return prisma.fundraisingDispute.findMany({ where: donorId ? { donation: { donorId } } : {}, orderBy: { createdAt: "desc" }, take: 100,
    include: { donation: { select: { id: true, amountCents: true, chargeAmountCents: true, paymentProvider: true, status: true, campaign: { select: { title: true } }, refundTransfer: { select: { id: true, status: true, failureCode: true } } } } } });
}
export function listOwnerCampaigns(ownerId) {
  return prisma.campaign.findMany({ where: { ownerId }, orderBy: { createdAt: "desc" }, take: 100,
    select: { id: true, slug: true, title: true, status: true, beneficiaryPhotoUrl: true, payoutRequests: { orderBy: { createdAt: "desc" }, take: 20,
      select: { id: true, status: true, requestedAmountCents: true, reviewNote: true, payouts: { select: { status: true } } } } } });
}

export async function completeTransfer(id, result) {
  return financeTransaction(async (tx) => {
    const initial = await tx.fundraisingTransfer.findUnique({ where: { id }, include: { payout: true, donation: true } });
    if (!initial) throw new Error("TRANSFER_NOT_FOUND");
    const campaignId = initial.payout?.campaignId || initial.donation.campaignId;
    await lockCampaign(tx, campaignId);
    const transfer = await tx.fundraisingTransfer.findUnique({ where: { id } });
    if (["succeeded", "failed"].includes(transfer.status)) return { status: transfer.status, duplicate: true };
    if (transfer.status !== "processing") throw new Error("TRANSFER_NOT_PROCESSING");
    const status = result.success ? "succeeded" : "failed";
    await tx.fundraisingTransfer.update({ where: { id }, data: { status, providerReceipt: result.receipt || null,
      failureCode: result.success ? null : result.code, completedAt: new Date() } });
    if (initial.payout) {
      await tx.payout.update({ where: { id: initial.payout.id }, data: { status: result.success ? "COMPLETED" : "FAILED",
        providerReceipt: result.receipt || null, failureReason: result.success ? null : result.code, completedAt: result.success ? new Date() : null } });
    } else if (result.success) {
      const donation = await tx.donation.findUnique({ where: { id: initial.donation.id } });
      assertDonationStatusTransition(donation.status, "refunded");
      const dispute = await tx.fundraisingDispute.findUnique({ where: { donationId: donation.id } });
      assertFundraisingDisputeTransition(dispute?.status, "refunded");
      await tx.donation.update({ where: { id: donation.id }, data: { status: "refunded", refundedAt: new Date() } });
      const resolved = await tx.fundraisingDispute.updateMany({ where: { donationId: donation.id, status: dispute.status }, data: { status: "refunded", resolvedAt: new Date() } });
      if (!resolved.count) throw new Error("DISPUTE_ALREADY_RESOLVED");
    } else if (initial.donation) {
      await tx.fundraisingTransfer.update({ where: { id }, data: { reservedCents: initial.donation.beneficiaryAmountCents ?? initial.donation.amountCents } });
    }
    await trustAudit(tx, null, campaignId, "TRANSFER", id, "TRANSFER_SETTLED", { status: "processing" }, { status, receipt: result.receipt || null, code: result.code || null });
    return { status, campaignId };
  });
}
