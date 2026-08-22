import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";
import { NextResponse } from "next/server";
import logger from '@/lib/logger'

const log = logger.child({ route: '/api/admin/payouts' })

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason || "Unauthorized" }, { status: 401 });
  }

  try {
    const withdrawals = await prisma.withdrawalRequest.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
        payouts: {
          select: { id: true, status: true, mpesaReceipt: true, amount: true, netAmount: true },
        },
      },
    });

    return NextResponse.json({ withdrawals });
  } catch (error) {
    log.error({ err: error }, 'Admin payouts fetch failed');
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function PATCH(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason || "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { withdrawalId, action, fee, mpesaReceipt, failureReason } = body;

    if (!withdrawalId || !action) {
      return NextResponse.json({ error: "withdrawalId and action are required" }, { status: 400 });
    }

    const withdrawal = await prisma.withdrawalRequest.findUnique({
      where: { id: withdrawalId },
      select: { id: true, userId: true, amount: true, status: true },
    });

    if (!withdrawal) {
      return NextResponse.json({ error: "Withdrawal not found" }, { status: 404 });
    }

    if (withdrawal.status !== "PENDING") {
      return NextResponse.json({ error: "Withdrawal already processed" }, { status: 400 });
    }

    if (action === "APPROVE") {
      const parsedFee = fee === undefined || fee === null || fee === "" ? 0 : Number(fee);
      const amount = Number(withdrawal.amount);
      if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(parsedFee) || parsedFee < 0 || parsedFee >= amount) {
        return NextResponse.json({ error: "Fee must be non-negative and less than the withdrawal amount" }, { status: 400 });
      }
      const netAmount = amount - parsedFee;

      const [payoutRecord, updatedWithdrawal] = await prisma.$transaction(async (tx) => {
        const balance = await tx.vendorBalance.findUnique({ where: { userId: withdrawal.userId } });
        if (!balance || Number(balance.heldAmount) < amount) {
          throw new Error("HELD_BALANCE_MISMATCH");
        }
        const pr = await tx.payoutTransaction.create({
          data: {
            userId: withdrawal.userId,
            withdrawalId,
            amount,
            fee: parsedFee,
            netAmount: netAmount > 0 ? netAmount : 0,
            mpesaReceipt: mpesaReceipt || null,
            status: "COMPLETED",
            completedAt: new Date(),
          },
        });
        const uw = await tx.withdrawalRequest.update({
          where: { id: withdrawalId },
          data: { status: "COMPLETED", processedAt: new Date() },
        });
        await tx.vendorBalance.update({
          where: { userId: withdrawal.userId },
          data: { heldAmount: { decrement: amount } },
        });
        return [pr, uw];
      });

      return NextResponse.json({ payout: payoutRecord, withdrawal: updatedWithdrawal }, { status: 200 });
    }

    if (action === "REJECT") {
      const updated = await prisma.$transaction(async (tx) => {
        const balance = await tx.vendorBalance.findUnique({ where: { userId: withdrawal.userId } });
        if (!balance || Number(balance.heldAmount) < Number(withdrawal.amount)) {
          throw new Error("HELD_BALANCE_MISMATCH");
        }
        await tx.vendorBalance.update({
          where: { userId: withdrawal.userId },
          data: { balance: { increment: withdrawal.amount }, heldAmount: { decrement: withdrawal.amount } },
        });
        return tx.withdrawalRequest.update({
          where: { id: withdrawalId, status: "PENDING" },
          data: { status: "FAILED", note: failureReason || undefined, processedAt: new Date() },
        });
      });
      return NextResponse.json({ withdrawal: updated }, { status: 200 });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    log.error({ err: error }, 'Admin payout action failed');
    if (error.message === "HELD_BALANCE_MISMATCH") return NextResponse.json({ error: "Vendor held balance is inconsistent" }, { status: 409 });
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason || "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { userId, amount, phoneNumber, note } = body;

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || !/^254\d{9,12}$/.test(String(phoneNumber).replace(/[\s-]/g, ""))) {
      return NextResponse.json({ error: "Valid positive amount and Kenyan phone number are required" }, { status: 400 });
    }

    if (!userId || !amount || !phoneNumber) {
      return NextResponse.json(
        { error: "userId, amount, and phoneNumber are required" },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, name: true, email: true },
    });

    if (!user || user.role !== "VENDOR") {
      return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
    }

    const withdrawal = await prisma.$transaction(async (tx) => {
      const balance = await tx.vendorBalance.findUnique({ where: { userId } });
      if (!balance || Number(balance.balance) < parsedAmount) throw new Error("INSUFFICIENT_BALANCE");
      const created = await tx.withdrawalRequest.create({
        data: { userId, amount: parsedAmount, phoneNumber: String(phoneNumber).replace(/[\s-]/g, ""), note: note || null, status: "PENDING" },
        include: { user: { select: { id: true, name: true, email: true } } },
      });
      await tx.vendorBalance.update({
        where: { userId },
        data: { balance: { decrement: parsedAmount }, heldAmount: { increment: parsedAmount } },
      });
      return created;
    });

    return NextResponse.json({ withdrawal }, { status: 201 });
  } catch (error) {
    log.error({ err: error }, 'Withdrawal creation failed');
    if (error.message === "INSUFFICIENT_BALANCE") return NextResponse.json({ error: "Insufficient vendor balance" }, { status: 400 });
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
