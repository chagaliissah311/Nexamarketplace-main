import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { exportNomineesCSV } from "@/modules/voting/index.js";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason }, { status: 401 });
  }

  try {
    const csv = await exportNomineesCSV();

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="nominees-export-${Date.now()}.csv"`,
      },
    });
  } catch (error) {
    return NextResponse.json({ error: "Failed to export nominees" }, { status: 500 });
  }
}
