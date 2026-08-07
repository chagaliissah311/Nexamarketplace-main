import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { getVoteAuditLogs } from "@/services/voting.service";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const voteId = searchParams.get("voteId") || undefined;
    const userId = searchParams.get("userId") || undefined;
    const optionId = searchParams.get("optionId") || undefined;
    const paymentStatus = searchParams.get("paymentStatus") || undefined;
    const page = Number(searchParams.get("page")) || 1;
    const limit = Math.min(100, Number(searchParams.get("limit")) || 50);

    const result = await getVoteAuditLogs({ voteId, userId, optionId, paymentStatus, page, limit });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return NextResponse.json({ success: false, error: "Failed to fetch audit logs" }, { status: 500 });
  }
}
