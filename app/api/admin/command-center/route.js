import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { getAdminCommandCenter } from "@/modules/administration";

export const dynamic = "force-dynamic";
export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: 401 });
  const query = new URL(request.url).searchParams.get("q") || "";
  try { return NextResponse.json(await getAdminCommandCenter(query)); }
  catch { return NextResponse.json({ error: "Unable to load admin command center" }, { status: 500 }); }
}
