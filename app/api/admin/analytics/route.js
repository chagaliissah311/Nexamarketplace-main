import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { getPlatformAnalytics } from "@/modules/administration";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: 401 });
  try { return NextResponse.json(await getPlatformAnalytics()); }
  catch { return NextResponse.json({ error: "Unable to load platform analytics" }, { status: 500 }); }
}
