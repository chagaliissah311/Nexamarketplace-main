import { createWithdrawal, getWithdrawalsForAdmin, normalizePayoutPhone, reviewWithdrawal } from "@/modules/payouts";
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
    const withdrawals = await getWithdrawalsForAdmin();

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

    const result = await reviewWithdrawal(withdrawalId, action, { fee, mpesaReceipt, failureReason });
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    log.error({ err: error }, 'Admin payout action failed');
    if (error.message === "WITHDRAWAL_NOT_FOUND") return NextResponse.json({ error: "Withdrawal not found" }, { status: 404 });
    if (error.message === "WITHDRAWAL_ALREADY_PROCESSED") return NextResponse.json({ error: "Withdrawal already processed" }, { status: 400 });
    if (["INVALID_WITHDRAWAL_ACTION", "INVALID_PAYOUT_FEE", "PAYOUT_FEE_TOO_HIGH"].includes(error.message)) return NextResponse.json({ error: "Invalid action or payout fee" }, { status: 400 });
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
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || !/^254\d{9,12}$/.test(normalizePayoutPhone(phoneNumber))) {
      return NextResponse.json({ error: "Valid positive amount and Kenyan phone number are required" }, { status: 400 });
    }

    if (!userId || !amount || !phoneNumber) {
      return NextResponse.json(
        { error: "userId, amount, and phoneNumber are required" },
        { status: 400 }
      );
    }

    const withdrawal = await createWithdrawal(userId, parsedAmount, phoneNumber, note);

    return NextResponse.json({ withdrawal }, { status: 201 });
  } catch (error) {
    log.error({ err: error }, 'Withdrawal creation failed');
    if (error.message === "VENDOR_REQUIRED") return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
    if (error.message === "INSUFFICIENT_BALANCE") return NextResponse.json({ error: "Insufficient vendor balance" }, { status: 400 });
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
