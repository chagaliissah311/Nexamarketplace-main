import prisma from "@/lib/prisma";

export async function settleMpesaContribution(checkoutRequestId, amount, receipt, phone) {
  const order = await prisma.contributionOrder.findFirst({ where: { checkoutRequestId, paymentMethod: "MPESA" } });
  if (!order) return { settled: false, reason: "Contribution order not found" };
  if (Math.abs(Number(amount) - Number(order.amount)) > 0.01) return { settled: false, reason: "Amount mismatch" };
  if (order.isPaid) return { settled: true, alreadyPaid: true, contributionOrderId: order.id };
  const contribution = await prisma.contribution.findUnique({ where: { id: order.contributionId } });
  if (!contribution?.contributorId) return { settled: false, reason: "Contributor not found" };
  await prisma.$transaction(async (tx) => {
    const current = await tx.contributionOrder.findUnique({ where: { id: order.id } });
    if (!current || current.isPaid) return;
    await tx.contributionOrder.update({ where: { id: order.id }, data: { isPaid: true, mpesaReceipt: receipt || undefined } });
    await tx.contributionDownload.create({ data: { contributionId: order.contributionId, userId: order.userId, amountPaid: order.amount, contributorEarning: order.contributorEarning, paymentMethod: "MPESA", orderId: order.id } });
    await tx.contribution.update({ where: { id: order.contributionId }, data: { downloads: { increment: 1 }, revenue: { increment: order.contributorEarning } } });
    await tx.contributorProfile.update({ where: { userId: contribution.contributorId }, data: { totalEarnings: { increment: order.contributorEarning }, totalDownloads: { increment: 1 } } });
  });
  return { settled: true, contributionOrderId: order.id };
}
