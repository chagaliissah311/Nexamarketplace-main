// Vendor payout application service. Consumers import through modules/payouts/index.js.
import prisma from "@/lib/prisma";

export async function findUserWithdrawals(userId) {
  return prisma.withdrawalRequest.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: { user: { select: { id: true, name: true, email: true } } },
  });
}

export async function createWithdrawal(userId, amount, phoneNumber, note) {
  const vendor = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (!vendor || vendor.role !== "VENDOR") throw new Error("Vendor account required");

  const parsedAmount = Number(amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) throw new Error("Valid amount is required");

  const balance = await prisma.vendorBalance.findUnique({ where: { userId } });
  if (!balance) {
    throw new Error("No vendor account found");
  }

  const available = Number(balance.balance);
  if (parsedAmount > available) {
    throw new Error("Insufficient balance");
  }

  return prisma.$transaction(async (tx) => {
    const withdrawal = await tx.withdrawalRequest.create({
      data: { userId, amount: parsedAmount, phoneNumber: String(phoneNumber).replace(/[\s-]/g, ""), note, status: "PENDING" },
    });

    await tx.vendorBalance.update({
      where: { userId },
      data: { balance: { decrement: parsedAmount }, heldAmount: { increment: parsedAmount } },
    });

    return withdrawal;
  });
}
