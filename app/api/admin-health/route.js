import { NextResponse } from "next/server";
import logger from "@/lib/logger";

// Simple in-memory cache to avoid hitting DB/Redis repeatedly. TTL in ms.
const CACHE_TTL_MS = parseInt(process.env.ADMIN_HEALTH_CACHE_MS || '10000', 10);
let _cached = { until: 0, data: null };

const log = logger.child({ route: "/api/admin-health" });

async function getDependencies() {
  const [{ default: prisma, getPoolStats }, { requireAdmin }] = await Promise.all([
    import("@/lib/prisma"),
    import("@/lib/adminAuth"),
  ]);
  const { default: redis } = await import("@/lib/redisClient");
  return { prisma, getPoolStats, requireAdmin, redis };
}

export async function GET(request) {
  const { prisma, getPoolStats, requireAdmin, redis } = await getDependencies();
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    log.warn({ reason: admin.reason }, "Unauthorized admin-health attempt");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Serve from short-lived in-memory cache when available
  if (_cached.until > Date.now() && _cached.data) {
    return NextResponse.json(_cached.data, { status: _cached.data._status || 200 });
  }

  // Try Upstash/shared Redis cache fallback before doing DB checks
  try {
    if (redis && typeof redis.get === 'function') {
      const cachedRaw = await redis.get('admin_health_cache');
      if (cachedRaw) {
        let parsed = cachedRaw;
        if (typeof cachedRaw === 'string') {
          try { parsed = JSON.parse(cachedRaw) } catch (e) { parsed = null }
        }
        if (parsed) {
          // populate in-memory cache for quick subsequent reads
          _cached = { until: Date.now() + CACHE_TTL_MS, data: parsed };
          return NextResponse.json(parsed, { status: parsed._status || 200 });
        }
      }
    }
  } catch (err) {
    log.warn({ err }, 'Failed reading admin_health_cache from Redis (optional)');
  }

  const started = Date.now();
  const result = { timestamp: new Date().toISOString(), uptimeMs: process.uptime() * 1000 };

  try {
    const dbStart = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    result.database = { status: 'up', durationMs: Date.now() - dbStart };
  } catch (err) {
    log.error({ err }, 'DB connection failed in admin-health');
    result.database = { status: 'down', error: String(err) };
  }

  try {
    const schemaCheck = await prisma.$queryRaw`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      AND table_name IN ('Order', 'Product', 'Store', 'User', 'invoice_counters')
    `;
    result.schema = { status: schemaCheck.length === 5 ? 'ok' : 'partial', tablesFound: schemaCheck.map(r => r.table_name) };
  } catch (err) {
    log.warn({ err }, 'Schema check failed');
    result.schema = { status: 'error', error: String(err) };
  }

  try {
    // getPoolStats is exported from lib/prisma
    const poolStats = getPoolStats();
    result.pool = poolStats || { totalCount: 0, idleCount: 0, waitingCount: 0 };
  } catch (err) {
    log.warn({ err }, 'Pool stats read failed');
    result.pool = { error: String(err) };
  }

  // Redis metrics (best-effort): ping latency and INFO fields
  try {
    const r = redis;
    if (r && typeof r.ping === 'function') {
      const pingStart = Date.now();
      await r.ping();
      result.redis = { pingMs: Date.now() - pingStart };
    }

    if (r && typeof r.info === 'function') {
      const infoRaw = await r.info();
      // infoRaw may be string; parse key fields
      const infoText = typeof infoRaw === 'string' ? infoRaw : '';
      const info = {};
      infoText.split('\n').forEach(line => {
        const [k, v] = line.split(':');
        if (!k || v === undefined) return;
        info[k.trim()] = v.trim();
      });
      result.redis = { ...(result.redis || {}), info: {
        used_memory: info.used_memory || null,
        connected_clients: info.connected_clients || null,
        db0_keys: info.db0 ? (info.db0.match(/keys=(\d+)/) || [])[1] || null : null,
      } };
    }
  } catch (err) {
    log.warn({ err }, 'Redis metrics failed (optional)');
    result.redis = { error: String(err) };
  }

  result.durationMs = Date.now() - started;

  const status = result.database?.status === 'up' && result.schema?.status === 'ok' ? 200 : 503;

  // attach status for cached response retrieval and set cache
  result._status = status;
  _cached = { until: Date.now() + CACHE_TTL_MS, data: result };

  // Persist to shared Redis cache (best-effort) so other instances can reuse
  try {
    if (redis) {
      const ttlSec = Math.max(1, Math.ceil(CACHE_TTL_MS / 1000));
      if (typeof redis.set === 'function') {
        await redis.set('admin_health_cache', JSON.stringify(result), { ex: ttlSec });
      } else if (typeof redis.setex === 'function') {
        // fallback client signature: setex(key, seconds, value)
        await redis.setex('admin_health_cache', ttlSec, JSON.stringify(result));
      }
    }
  } catch (err) {
    log.warn({ err }, 'Failed writing admin_health_cache to Redis (optional)');
  }

  return NextResponse.json(result, { status });
}
