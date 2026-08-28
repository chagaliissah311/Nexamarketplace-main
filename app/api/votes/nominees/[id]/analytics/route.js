import { NextResponse } from "next/server";
import { getNomineeAnalytics } from "@/modules/voting/index.js";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  try {
    const { id } = await params;
    const data = await getNomineeAnalytics(id);
    if (!data) {
      return NextResponse.json({ success: false, error: "Nominee not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return NextResponse.json({ success: false, error: "Failed to fetch nominee analytics" }, { status: 500 });
  }
}
