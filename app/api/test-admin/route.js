import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/test-admin" });
export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) {
      log.warn({ reason: admin.reason }, "Unauthorized admin test request");
      return NextResponse.json({ authorized: false, isAdmin: false, error: admin.reason }, { status: 401 });
    }

    log.info({ adminId: admin.userId }, "Admin test endpoint accessed");
    return NextResponse.json({ authorized: true, isAdmin: true, userId: admin.userId });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Admin test endpoint failed");
    return NextResponse.json({ authorized: false, isAdmin: false, error: "Internal Server Error" }, { status: 500 });
  }
}
