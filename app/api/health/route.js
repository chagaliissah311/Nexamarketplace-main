import { NextResponse } from 'next/server';
import logger from '@/lib/logger';
import prisma, { getPoolStats } from '@/lib/prisma';
import redis, { hasRedis } from '@/lib/redisClient';

export async function GET() {
  try {
    const uptime = process.uptime();
    let db = null;
    try {
      if (typeof getPoolStats === 'function') db = getPoolStats();
    } catch (e) {
      logger.warn({ err: e?.message }, 'Failed to read DB pool stats');
    }

    let redisStatus = { configured: hasRedis };
    if (hasRedis) {
      try {
        const pong = await redis.ping();
        redisStatus.pong = pong;
      } catch (e) {
        redisStatus.error = String(e?.message || e);
      }
    }

    return NextResponse.json({ status: 'ok', uptime, db, redis: redisStatus });
  } catch (error) {
    logger.error({ err: error?.message }, 'Health check failed');
    return NextResponse.json({ status: 'error' }, { status: 500 });
  }
}
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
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
    await prisma.$queryRaw`SELECT 1`;
    checks.database = "up";
    checks.dbMs = Date.now() - dbStart;
  } catch (error) {
    checks.database = "down";
    checks.error = "Database connection failed";
    log.error({ err: error }, "Database health check failed");
    captureMessage("Database health check failed", "error", { database: "down" });
  }

  try {
    const schemaCheck = await prisma.$queryRaw`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      AND table_name IN ('Order', 'Product', 'Store', 'User', 'invoice_counters')
      ORDER BY table_name
    `;
    checks.schema = schemaCheck.length === 5 ? "ok" : "partial";
    checks.tablesFound = schemaCheck.map((r) => r.table_name);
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
