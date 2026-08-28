import { NextResponse } from "next/server";
import { checkCoreSchema, checkDatabaseConnection } from "@/modules/operations";
import logger from "@/lib/logger";
import { captureMessage } from "@/lib/sentry";
import { requireAdmin } from "@/lib/adminAuth";

const log = logger.child({ route: "/api/health" });

export const dynamic = "force-dynamic";

export async function GET(request) {
  // 🔐 Gate: Require admin authentication
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    log.warn({ reason: admin.reason }, "Unauthorized health check attempt");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = Date.now();
  const checks = {
    database: "down",
    schema: "unknown",
  };

  try {
    const dbStart = Date.now();
    const database = await checkDatabaseConnection();
    checks.database = database.status;
    checks.dbMs = database.durationMs || Date.now() - dbStart;
  } catch (error) {
    checks.database = "down";
    checks.error = "Database connection failed";
    log.error({ err: error }, "Database health check failed");
    captureMessage("Database health check failed", "error", { database: "down" });
  }

  try {
    const schemaCheck = await checkCoreSchema();
    checks.schema = schemaCheck.status;
    checks.tablesFound = schemaCheck.tablesFound;
  } catch (error) {
    checks.schema = "error";
    checks.schemaError = "Schema query failed";
    log.error({ err: error }, "Schema discovery failed");
  }

  const totalMs = Date.now() - startedAt;
  const isHealthy = checks.database === "up" && checks.schema === "ok";

  log.info(
    {
      database: checks.database,
      schema: checks.schema,
      totalMs,
      event: "health_check",
    },
    isHealthy ? "Health check passed" : "Health check degraded"
  );

  return NextResponse.json(
    {
      status: isHealthy ? "healthy" : "degraded",
      timestamp: new Date().toISOString(),
      uptimeMs: process.uptime() * 1000,
      checks,
      durationMs: totalMs,
    },
    { status: isHealthy ? 200 : 503 }
  );
}
