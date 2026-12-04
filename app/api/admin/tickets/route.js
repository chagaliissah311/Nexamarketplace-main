import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { listAdminTickets } from "@/modules/ticketing";
import logger from "@/lib/logger";

export const dynamic = "force-dynamic";
const log = logger.child({ route: "/api/admin/tickets" });

export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: admin.userId ? 403 : 401 });
  }

  const limit = await checkRateLimit(`admin-ticket-records:${admin.userId}`, 60, 60_000);
  if (!limit.allowed) {
    const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } },
    );
  }

  const { searchParams } = new URL(request.url);
  const cursor = searchParams.get("cursor");
  const parsedTake = Number.parseInt(searchParams.get("limit") || "50", 10);
  const take = Number.isFinite(parsedTake) ? Math.min(Math.max(parsedTake, 1), 100) : 50;

  try {
    const result = await listAdminTickets({ cursor, take });
    const response = process.env.PHYSICAL_TICKETS_ENABLED === "true"
      ? { ...result, physicalTicketsEnabled: true }
      : result;
    return NextResponse.json(response, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    log.error({ err: error, adminId: admin.userId }, "Admin ticket records query failed");
    return NextResponse.json({ error: "Unable to load ticket records." }, { status: 500 });
  }
}
