import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { readAllTransactions, readTransactionSummary } from "@/modules/administration/transactions.repository.js";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) return NextResponse.json({ error: "Unauthorized", isAdmin: false }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const take = Math.min(parseInt(searchParams.get("limit") || "50", 10), 100);
    const kind = searchParams.get("kind") || null;
    const status = searchParams.get("status") || null;

    const [transactions, summary] = await Promise.all([
      readAllTransactions({ cursor, take, kind, status }),
      readTransactionSummary(),
    ]);

    return NextResponse.json({ ...transactions, summary });
  } catch (error) {
    return NextResponse.json({ error: "Unable to load transactions" }, { status: 500 });
  }
}