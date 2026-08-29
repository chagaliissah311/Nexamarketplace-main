import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { updatePollSchedules } from "@/modules/voting";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason }, { status: 401 });
  }

  try {
    const result = await updatePollSchedules();
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return NextResponse.json({ success: false, error: "Failed to update poll schedules" }, { status: 500 });
  }
}
