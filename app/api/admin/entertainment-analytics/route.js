import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { getEntertainmentAdminAnalytics } from "@/services/adminAnalytics";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const analytics = await getEntertainmentAdminAnalytics();
    return NextResponse.json(analytics);
  } catch (error) {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
