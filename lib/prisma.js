import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import logger from "./logger.js";

const globalForPrisma = globalThis;
const monitorQueries = process.env.MONITOR_DB_QUERIES === "true";
const slowQueryThresholdMs = Math.max(
  Number(process.env.DATABASE_SLOW_QUERY_THRESHOLD_MS || "1000"),
  0
);

function positiveInteger(value, fallback, maximum = Number.MAX_SAFE_INTEGER) {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0
    ? Math.min(parsed, maximum)
    : fallback;
}

const rawConnectionString =
  process.env.DATABASE_URL ||
  process.env.DIRECT_URL ||
  "postgres://dummy:dummy@localhost:5432/dummy";

/**
 * Strips query params that `pg` doesn't understand while keeping sslmode which
 * `pg` does handle. This keeps Neon connection strings explicit and safe for
 * Prisma/pg while preserving the expected SSL negotiation mode.
 */
export function cleanConnectionString(cs) {
  try {
    const url = new URL(cs);
    url.searchParams.delete("channel_binding");
    url.searchParams.set("statement_timeout", String(positiveInteger(process.env.DATABASE_STATEMENT_TIMEOUT, 30000, 120000)));
    url.searchParams.set("lock_timeout", String(positiveInteger(process.env.DATABASE_LOCK_TIMEOUT, 5000, 30000)));
    url.searchParams.set("idle_in_transaction_session_timeout", String(positiveInteger(process.env.DATABASE_IDLE_TRANSACTION_TIMEOUT, 10000, 120000)));
    url.searchParams.set("connect_timeout", String(positiveInteger(process.env.DATABASE_CONNECT_TIMEOUT_SECONDS, 5, 60)));

    if (url.hostname.includes("-pooler.") || !url.searchParams.has("sslmode")) {
      url.searchParams.set("sslmode", "verify-full");
    }

    return url.toString();
  } catch {
    return cs;
  }
}

const connectionString = cleanConnectionString(rawConnectionString);

const isLocalDatabaseHost = (() => {
  try {
    const url = new URL(connectionString);
    const host = (url.hostname || "").toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch {
    return false;
  }
})();

/**
 * Production-optimized connection pool configuration
 * Tuned for 1000+ concurrent users and high-throughput scenarios
 */
const poolConfig = {
  connectionString,
  // Keep this deliberately small in serverless deployments. Every warm runtime
  // owns a pool, so a default of 20 can multiply into thousands of connections.
  max: positiveInteger(
    process.env.DATABASE_CONNECTION_POOL_SIZE || process.env.DATABASE_POOL_MAX,
    process.env.VERCEL ? 5 : 10,
    100
  ),
  // Idle timeout: 30 seconds (connection reclaimed if unused)
  idleTimeoutMillis: positiveInteger(
    process.env.DATABASE_IDLE_TIMEOUT || process.env.DATABASE_POOL_IDLE_TIMEOUT,
    30000,
    300000
  ),
  // Connection timeout: 10 seconds (fail fast on connection issues)
  connectionTimeoutMillis: positiveInteger(
    process.env.DATABASE_CONNECTION_TIMEOUT || process.env.POSTGRES_CONNECTION_TIMEOUT || process.env.DATABASE_POOL_CONNECTION_TIMEOUT,
    5000,
    60000
  ),
  keepAlive: true,
  keepAliveInitialDelayMillis: 5000,
  // Test workers must be able to terminate after their assertions complete.
  allowExitOnIdle: process.env.NODE_ENV === "test",
  // Statement cache: 200 queries (Neon supports caching)
  statement_timeout: positiveInteger(process.env.DATABASE_STATEMENT_TIMEOUT, 30000, 120000),
  // Remote database certificates must chain to a trusted CA. Never silently
  // disable verification in production; local development does not use TLS.
  ssl: isLocalDatabaseHost ? false : { rejectUnauthorized: true },
};

const pool = globalForPrisma.pool ?? new pg.Pool(poolConfig);
globalForPrisma.pool = pool;

const MAX_DB_RETRIES = 1;
const BASE_DB_RETRY_DELAY_MS = Number(process.env.DB_RETRY_DELAY_MS || "1000");

function isDbConnectionError(error) {
  const message = String(error?.message || error || "").toLowerCase();
  return ["ETIMEDOUT", "P2024", "P1001", "P1002", "P1017"].includes(error?.code) ||
    /timeout exceeded when trying to connect|timed out fetching a new connection|connection pool.*timeout|timeout.*connection pool|connection timeout|connect.*timeout|timeout.*connect|econnrefused|econreset|connection terminated|connection refused|connection reset/i.test(
    message
  );
}

async function withDbRetry(fn, retries = MAX_DB_RETRIES) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const message = (error && error.message) || "";
      const retryable = isDbConnectionError(error);
      if (!retryable || attempt === retries) break;
      const delay = BASE_DB_RETRY_DELAY_MS * Math.pow(2, attempt);
      logger.warn(
        { err: message, attempt, retries, delayMs: delay },
        "Transient DB error; retrying..."
      );
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}

try {
  if (pool.on) {
    if (typeof pool.setMaxListeners === "function") {
      pool.setMaxListeners(Math.max(pool.getMaxListeners?.() || 0, 20));
    }

    const existingErrorListeners =
      typeof pool.listeners === "function" ? pool.listeners("error").length : 0;

    if (existingErrorListeners === 0) {
      pool.on("error", (err) => {
        logger.error({ err }, "Postgres pool error");
      });
    }
  }
} catch (e) {
  try {
    logger.warn({ err: e }, "Failed to attach pool error listener");
  } catch {}
}

let prisma = globalForPrisma.prisma ?? null;
let prismaInitializationError = null;

try {
  const { PrismaClient } = await import("@prisma/client");
  const adapter = globalForPrisma.adapter ?? new PrismaPg(pool);

  prisma =
    globalForPrisma.prisma ??
    new PrismaClient({
      adapter,
      ...(monitorQueries
        ? { log: [{ emit: "event", level: "query" }] }
        : {}),
    });

  globalForPrisma.prisma = prisma;
} catch (error) {
  prismaInitializationError = error;
  logger.error({ err: error }, "Failed to initialize Prisma client");
}

export default prisma;
export { prismaInitializationError };

/**
 * Utility: expose pool stats for lightweight monitoring and diagnostics.
 */
export function getPoolStats() {
  try {
    return {
      totalCount: pool.totalCount || 0,
      idleCount: pool.idleCount || 0,
      waitingCount: pool.waitingCount || 0,
    };
  } catch (err) {
    try {
      logger.warn({ err }, "Failed to read pool stats");
    } catch {}
    return { totalCount: 0, idleCount: 0, waitingCount: 0 };
  }
}

// Optional runtime emission of pool metrics when MONITOR_DB_POOL=true
if (process.env.MONITOR_DB_POOL === "true") {
  setInterval(() => {
    try {
      const s = getPoolStats();
      logger.info({ pool: s }, "db_pool_metrics");
    } catch (e) {
      try {
        logger.warn({ err: e }, "Failed to emit db pool metrics");
      } catch {}
    }
  }, parseInt(process.env.MONITOR_DB_POOL_INTERVAL_MS || "15000", 10));
}

// Optional query-level logging for Prisma when enabled
if (monitorQueries && prisma && !globalForPrisma.prismaSlowQueryListenerAttached) {
  try {
    prisma.$on("query", (event) => {
      try {
        if (event.duration >= slowQueryThresholdMs) {
          // Deliberately omit bound parameters: they may contain personal data or secrets.
          logger.warn(
            { query: event.query, durationMs: event.duration, thresholdMs: slowQueryThresholdMs },
            "prisma.slow_query"
          );
        }
      } catch (err) {
        logger.warn({ err }, "Failed to log Prisma slow query");
      }
    });
    globalForPrisma.prismaSlowQueryListenerAttached = true;
  } catch (err) {
    logger.warn({ err }, "Prisma query logging not available");
  }
}

export { withDbRetry, isDbConnectionError };
