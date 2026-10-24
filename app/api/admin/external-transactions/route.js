import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { createExternalTransaction, listExternalTransactions } from "@/modules/external-transactions";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/admin/external-transactions" });

export const dynamic = "force-dynamic";

function serializeTransaction(transaction) {
  return {
    ...transaction,
    amount: Number(transaction.amount),
  };
}

export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason }, { status: admin.userId ? 403 : 401 });
  }

  try {
    const result = await listExternalTransactions();
    return NextResponse.json({
      ...result,
      transactions: result.transactions.map(serializeTransaction),
    });
  } catch (error) {
    log.error({ err: error }, "Unable to load external transactions");
    return NextResponse.json({ error: "Unable to load external transactions" }, { status: 500 });
  }
}

export async function POST(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason }, { status: admin.userId ? 403 : 401 });
  }

  try {
    const transaction = await createExternalTransaction(await request.json(), admin.userId);
    return NextResponse.json({ transaction: serializeTransaction(transaction) }, { status: 201 });
  } catch (error) {
    if (error.name === "ZodError" || error instanceof SyntaxError) {
      return NextResponse.json({ error: "Check the transaction fields and try again" }, { status: 400 });
    }
    log.error({ err: error }, "Unable to record external transaction");
    return NextResponse.json({ error: "Unable to record external transaction" }, { status: 500 });
  }
}
