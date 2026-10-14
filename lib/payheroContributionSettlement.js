import prisma from "@/lib/prisma";
import { getPayHeroTransactionStatus } from "@/lib/payhero";

export async function settlePayHeroContribution(references) {
  const values = [...new Set((Array.isArray(references) ? references : [references]).filter((value) => typeof value === "string" && value))];
  if (!values.length) return null;
  const order = await prisma.contributionOrder.findFirst({
    where: { paymentMethod: "PAYHERO", OR: [{ payheroReference: { in: values } }, { payheroMerchantReference: { in: values } }] },
  });
  if (!order) return null;
  if (order.isPaid) return { settled: true, alreadyPaid: true, contributionOrderId: order.id };
  if (!order.payheroMerchantReference) return { settled: false, status: "PENDING", contributionOrderId: order.id };

  const lookupReference = order.payheroReference || values.find((value) => value !== order.payheroMerchantReference) || order.payheroMerchantReference;
  let payload;
  try { payload = await getPayHeroTransactionStatus(lookupReference); }
  catch (error) {
    if (error.status === 404) return { settled: false, status: "PENDING", contributionOrderId: order.id };
    throw error;
  }
  const result = payload?.response || payload?.data || payload || {};
  const externalReference = result.ExternalReference || result.external_reference;
  const providerReference = result.reference || result.Reference;
  if (externalReference !== order.payheroMerchantReference || (order.payheroReference && providerReference && providerReference !== order.payheroReference)) {
    return { settled: false, reason: "PAYMENT_REFERENCE_MISMATCH", contributionOrderId: order.id };
  }
  const status = String(result.Status || result.status || "").toUpperCase();
  if (["FAILED", "CANCELLED"].includes(status)) return { settled: false, status: "FAILED", contributionOrderId: order.id };
  if (!["SUCCESS", "SUCCESSFUL", "COMPLETED"].includes(status)) return { settled: false, status: "PENDING", contributionOrderId: order.id };
  const receivedAmount = Number(result.Amount ?? result.amount);
  if (!Number.isFinite(receivedAmount) || Math.abs(receivedAmount - Number(order.amount)) > 0.01) return { settled: false, reason: "AMOUNT_MISMATCH", contributionOrderId: order.id };

  const receipt = result.MpesaReceiptNumber || result.provider_reference || result.ProviderReference;
  const contribution = await prisma.contribution.findUnique({ where: { id: order.contributionId }, select: { contributorId: true } });
  if (!contribution?.contributorId) return { settled: false, reason: "CONTRIBUTOR_NOT_FOUND", contributionOrderId: order.id };
  const settled = await prisma.$transaction(async (tx) => {
    const claimed = await tx.contributionOrder.updateMany({ where: { id: order.id, paymentMethod: "PAYHERO", isPaid: false }, data: { isPaid: true, mpesaReceipt: receipt || undefined, payheroReference: providerReference || order.payheroReference || undefined } });
    if (!claimed.count) return false;
    await tx.contributionDownload.create({ data: { contributionId: order.contributionId, userId: order.userId, amountPaid: order.amount, contributorEarning: order.contributorEarning, paymentMethod: "PAYHERO", orderId: order.id } });
    await tx.contribution.update({ where: { id: order.contributionId }, data: { downloads: { increment: 1 }, revenue: { increment: order.contributorEarning } } });
    await tx.contributorProfile.update({ where: { userId: contribution.contributorId }, data: { totalEarnings: { increment: order.contributorEarning }, totalDownloads: { increment: 1 } } });
    return true;
  });
  return { settled, alreadyPaid: !settled, contributionOrderId: order.id };
}
