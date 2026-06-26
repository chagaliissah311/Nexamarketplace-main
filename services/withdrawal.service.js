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

  const balance = await prisma.vendorBalance.findUnique({ where: { userId } });
  if (!balance) throw new Error("No vendor account found");
  if (amount > balance.balance) throw new Error("Insufficient balance");

  return prisma.$transaction(async (tx) => {
    const withdrawal = await tx.withdrawalRequest.create({
      data: { userId, amount, phoneNumber: String(phoneNumber).replace(/[\s-]/g, ""), note, status: "PENDING" },
    });

    await tx.vendorBalance.update({
      where: { userId },
      data: { balance: { decrement: amount }, heldAmount: { increment: amount } },
    });

    return withdrawal;
  });
}
