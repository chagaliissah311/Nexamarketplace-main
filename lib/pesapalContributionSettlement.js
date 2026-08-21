import prisma from "@/lib/prisma";
import { getPesapalTransactionStatus } from "@/lib/pesapal";

export async function settlePesapalContribution(trackingId) {
  const providerResult = await getPesapalTransactionStatus(trackingId);
  const statusCode = String(providerResult.status_code ?? providerResult.statusCode ?? "");
  if (statusCode !== "1") return { settled: false, statusCode };
  const order = await prisma.contributionOrder.findFirst({ where: { pesapalTrackingId: trackingId, paymentMethod: "PESAPAL" } });
  if (!order) return { settled: false, reason: "Contribution order not found" };
  if (Math.abs(Number(providerResult.amount) - Number(order.amount)) > 0.01) return { settled: false, reason: "Amount mismatch" };
  if (order.isPaid) return { settled: true, alreadyPaid: true, contributionOrderId: order.id };

  const contribution = await prisma.contribution.findUnique({ where: { id: order.contributionId } });
  if (!contribution?.contributorId) return { settled: false, reason: "Contributor not found" };
  await prisma.$transaction(async (tx) => {
    const current = await tx.contributionOrder.findUnique({ where: { id: order.id } });
    if (!current || current.isPaid) return;
    await tx.contributionOrder.update({ where: { id: order.id }, data: { isPaid: true } });
    await tx.contributionDownload.create({ data: { contributionId: order.contributionId, userId: order.userId, amountPaid: order.amount, contributorEarning: order.contributorEarning, paymentMethod: "PESAPAL", orderId: order.id } });
    await tx.contribution.update({ where: { id: order.contributionId }, data: { downloads: { increment: 1 }, revenue: { increment: order.contributorEarning } } });
    await tx.contributorProfile.update({ where: { userId: contribution.contributorId }, data: { totalEarnings: { increment: order.contributorEarning }, totalDownloads: { increment: 1 } } });
  });
  return { settled: true, contributionOrderId: order.id };
}
