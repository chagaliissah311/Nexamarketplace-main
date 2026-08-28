import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { exportVotesCSV } from "@/modules/voting/index.js";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category") || undefined;
    const pollId = searchParams.get("pollId") || undefined;
    const startDate = searchParams.get("startDate") || undefined;
    const endDate = searchParams.get("endDate") || undefined;
    const paymentStatus = searchParams.get("paymentStatus") || undefined;
    const page = Number(searchParams.get("page")) || 1;
    const limit = Math.min(100, Number(searchParams.get("limit")) || 20);
    const format = searchParams.get("format") || "csv";

    const result = await exportVotesCSV({ category, pollId, startDate, endDate, paymentStatus, page, limit });

    if (format === "json") {
      return NextResponse.json({ success: true, votes: result.votes, total: result.total });
    }

    return new NextResponse(result.csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="votes-export-${Date.now()}.csv"`,
      },
    });
  } catch (error) {
    return NextResponse.json({ error: "Failed to export votes" }, { status: 500 });
  }
}
