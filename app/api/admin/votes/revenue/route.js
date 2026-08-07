import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { getRevenueDashboard } from "@/services/voting.service";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason }, { status: 401 });
  }

  try {
    const data = await getRevenueDashboard();
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return NextResponse.json({ success: false, error: "Failed to fetch revenue dashboard" }, { status: 500 });
  }
}
