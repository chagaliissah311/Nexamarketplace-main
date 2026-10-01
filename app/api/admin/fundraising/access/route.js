import { NextResponse } from "next/server";
import { getFundraisingAdminMemberships, grantFundraisingAdminRole, requireFundraisingAdminRole, revokeFundraisingAdminRole } from "@/modules/fundraising";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const admin = await requireFundraisingAdminRole(request, ["super_admin"]);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: admin.status || (admin.userId ? 403 : 401) });
  return NextResponse.json({ memberships: await getFundraisingAdminMemberships() }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request) {
  const admin = await requireFundraisingAdminRole(request, ["super_admin"]);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: admin.status || (admin.userId ? 403 : 401) });
  try {
    const membership = await grantFundraisingAdminRole(admin.userId, await request.json());
    return NextResponse.json({ membership });
  } catch (error) {
    if (error.name === "ZodError") return NextResponse.json({ error: "Invalid role assignment" }, { status: 400 });
    if (error.message === "ADMIN_TARGET_NOT_FOUND") return NextResponse.json({ error: error.message }, { status: 404 });
    if (["CANNOT_DOWNGRADE_SELF", "CANNOT_REVOKE_SELF"].includes(error.message)) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ error: "Unable to assign fundraising role" }, { status: 500 });
  }
}

export async function DELETE(request) {
  const admin = await requireFundraisingAdminRole(request, ["super_admin"]);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: admin.status || (admin.userId ? 403 : 401) });
  try {
    const { userId } = await request.json();
    return NextResponse.json({ membership: await revokeFundraisingAdminRole(admin.userId, userId) });
  } catch (error) {
    if (["CANNOT_REVOKE_SELF", "ADMIN_TARGET_NOT_FOUND"].includes(error.message)) return NextResponse.json({ error: error.message }, { status: error.message === "ADMIN_TARGET_NOT_FOUND" ? 404 : 400 });
    return NextResponse.json({ error: "Unable to revoke fundraising role" }, { status: 500 });
  }
}