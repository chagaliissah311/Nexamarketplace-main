// Vendor payout application service. Consumers import through modules/payouts/index.js.
import prisma from "@/lib/prisma";
import { listWithdrawalsForAdmin, processWithdrawal, reserveWithdrawal } from "./payouts.repository.js";

export function normalizePayoutPhone(phoneNumber) { return String(phoneNumber || "").replace(/[\s-]/g, ""); }
export function getWithdrawalsForAdmin() { return listWithdrawalsForAdmin(); }

export async function reviewWithdrawal(withdrawalId, action, input = {}) {
  if (!withdrawalId || !["APPROVE", "REJECT"].includes(action)) throw new Error("INVALID_WITHDRAWAL_ACTION");
  const fee = input.fee === undefined || input.fee === null || input.fee === "" ? 0 : Number(input.fee);
  if (!Number.isFinite(fee) || fee < 0) throw new Error("INVALID_PAYOUT_FEE");
  return processWithdrawal(withdrawalId, action, { ...input, fee });
}

export async function findUserWithdrawals(userId) {
  return prisma.withdrawalRequest.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: { user: { select: { id: true, name: true, email: true } } },
  });
}

export async function createWithdrawal(userId, amount, phoneNumber, note) {
  const parsedAmount = Number(amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 99999999.99) {
    throw new Error("Valid amount is required");
  }
  const normalizedPhone = normalizePayoutPhone(phoneNumber);
  if (!/^254\d{9}$/.test(normalizedPhone)) throw new Error("Valid Kenyan phone number is required");
  return reserveWithdrawal(userId, parsedAmount, normalizedPhone, note);
}
