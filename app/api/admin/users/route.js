import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { getAdministrationUsers } from "@/modules/administration";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason }, { status: admin.userId ? 403 : 401 });
  }
  try {
    const params = new URL(request.url).searchParams;
    return NextResponse.json(await getAdministrationUsers({
      query: params.get("q"), role: params.get("role"), page: params.get("page"), limit: params.get("limit"),
    }));
  } catch (error) {
    console.error("Unable to load administration users", error);
    return NextResponse.json({ error: "Unable to load users from the database" }, { status: 503 });
  }
}
