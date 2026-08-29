import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { createAuditLog } from "@/modules/administration";
import { changeAdministrationUserRole, getAdministrationUser } from "@/modules/administration";
export const dynamic = "force-dynamic";
export async function GET(request, { params }) { const admin = await requireAdmin(request); if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: 401 }); const { id } = await params; const user = await getAdministrationUser(id); return user ? NextResponse.json({ user }) : NextResponse.json({ error: "User not found" }, { status: 404 }); }
export async function PATCH(request, { params }) { const admin = await requireAdmin(request); if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: 401 }); const { id } = await params; const { role } = await request.json(); try { const user = await changeAdministrationUserRole(id, role); await createAuditLog({ userId: admin.userId, entityType: "USER", entityId: id, action: "ADMIN_ROLE_CHANGED", details: { role } }); return NextResponse.json({ user }); } catch (error) { return NextResponse.json({ error: error.message === "INVALID_ROLE" ? "Invalid role" : "Unable to update user" }, { status: 400 }); } }
