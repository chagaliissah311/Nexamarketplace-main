import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { getAdministrationAuditLogs } from "@/modules/administration";
export const dynamic = "force-dynamic";
export async function GET(request) { const admin = await requireAdmin(request); if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: 401 }); const params = new URL(request.url).searchParams; return NextResponse.json(await getAdministrationAuditLogs(params.get("page"), params.get("limit"))); }
