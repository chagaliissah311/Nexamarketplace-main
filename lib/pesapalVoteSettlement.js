import prisma from "@/lib/prisma";
import { getPesapalTransactionStatus } from "@/lib/pesapal";

export async function settlePesapalVote(trackingId) {
  const providerResult = await getPesapalTransactionStatus(trackingId);
  const statusCode = String(providerResult.status_code ?? providerResult.statusCode ?? "");
  if (statusCode !== "1") return { settled: false, statusCode };

  const vote = await prisma.vote.findFirst({ where: { pesapalTrackingId: trackingId, paymentMethod: "PESAPAL" }, include: { option: true, transaction: true } });
  if (!vote) return { settled: false, reason: "Vote not found" };
  const amount = Number(providerResult.amount);
  if (!Number.isFinite(amount) || Math.abs(amount - vote.totalPrice / 100) > 0.01) return { settled: false, reason: "Amount mismatch" };
  if (vote.paymentStatus === "COMPLETED") return { settled: true, alreadyPaid: true, voteId: vote.id };

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const current = await tx.vote.findUnique({ where: { id: vote.id } });
    if (!current || current.paymentStatus === "COMPLETED") return;
    await tx.vote.update({ where: { id: vote.id }, data: { paymentStatus: "COMPLETED", confirmedAt: now } });
    await tx.voteOption.update({ where: { id: vote.optionId }, data: { voteCount: { increment: vote.voteCount }, totalRevenue: { increment: vote.totalPrice } } });
    if (vote.transaction) {
      await tx.voteTransaction.update({ where: { id: vote.transaction.id }, data: { status: "COMPLETED", gateway: "PESAPAL", gatewayResponse: providerResult, processedAt: now } });
    } else {
      await tx.voteTransaction.create({ data: { voteId: vote.id, amount: vote.totalPrice, gateway: "PESAPAL", status: "COMPLETED", gatewayResponse: providerResult, processedAt: now } });
    }
  });
  return { settled: true, voteId: vote.id };
}
