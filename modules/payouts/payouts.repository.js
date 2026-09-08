import prisma from "@/lib/prisma";
import { recordWithdrawalDebit } from "@/modules/earnings";

export function listWithdrawalsForAdmin() {
  return prisma.withdrawalRequest.findMany({ orderBy: { createdAt: "desc" }, include: {
    user: { select: { id: true, name: true, email: true } },
    payouts: { select: { id: true, status: true, mpesaReceipt: true, amount: true, netAmount: true } },
  } });
}

export function reserveWithdrawal(userId, amount, phoneNumber, note) {
  return prisma.$transaction(async (tx) => {
    const vendor = await tx.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (!vendor || vendor.role !== "VENDOR") throw new Error("VENDOR_REQUIRED");
    const reserved = await tx.vendorBalance.updateMany({
      where: { userId, balance: { gte: amount } },
      data: { balance: { decrement: amount }, heldAmount: { increment: amount } },
    });
    if (!reserved.count) throw new Error("INSUFFICIENT_BALANCE");
    return tx.withdrawalRequest.create({
      data: { userId, amount, phoneNumber, note: note || null, status: "PENDING" },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
  });
}

export function processWithdrawal(id, action, input) {
  return prisma.$transaction(async (tx) => {
    const withdrawal = await tx.withdrawalRequest.findUnique({ where: { id }, select: { id: true, userId: true, amount: true, status: true } });
    if (!withdrawal) throw new Error("WITHDRAWAL_NOT_FOUND");
    if (withdrawal.status !== "PENDING") throw new Error("WITHDRAWAL_ALREADY_PROCESSED");
    const amount = Number(withdrawal.amount);
    if (action === "APPROVE" && input.fee >= amount) throw new Error("PAYOUT_FEE_TOO_HIGH");
    const claimed = await tx.withdrawalRequest.updateMany({
      where: { id, status: "PENDING" },
      data: action === "APPROVE"
        ? { status: "COMPLETED", processedAt: new Date() }
        : { status: "FAILED", note: input.failureReason || undefined, processedAt: new Date() },
    });
    if (!claimed.count) throw new Error("WITHDRAWAL_ALREADY_PROCESSED");
    const balanceUpdate = action === "APPROVE"
      ? { heldAmount: { decrement: amount } }
      : { balance: { increment: amount }, heldAmount: { decrement: amount } };
    const released = await tx.vendorBalance.updateMany({
      where: { userId: withdrawal.userId, heldAmount: { gte: amount } }, data: balanceUpdate,
    });
    if (!released.count) throw new Error("HELD_BALANCE_MISMATCH");
    const updatedWithdrawal = await tx.withdrawalRequest.findUnique({ where: { id } });
    if (action === "REJECT") return { withdrawal: updatedWithdrawal };
    const payout = await tx.payoutTransaction.create({ data: {
      userId: withdrawal.userId, withdrawalId: id, amount,
      fee: input.fee, netAmount: amount - input.fee,
      mpesaReceipt: input.mpesaReceipt || null, status: "COMPLETED", completedAt: new Date(),
    } });
    await recordWithdrawalDebit(tx, withdrawal);
    return { payout, withdrawal: updatedWithdrawal };
  });
}
