import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import logger from "./logger.js";

const globalForPrisma = globalThis;

const rawConnectionString =
  process.env.DATABASE_URL ||
  process.env.DIRECT_URL ||
  "postgres://dummy:dummy@localhost:5432/dummy";

/**
 * Strips query params that `pg` doesn't understand while keeping sslmode which
 * `pg` does handle. This prevents connection hangs without breaking Neon/Vercel
 * SSL negotiation.
 *
 * Neon pooled connections (`*-pooler.*`) use TLS termination at the pooler, so
 * `sslmode=verify-full` can hang or fail hostname verification. Force
 * `sslmode=require` for those URLs. Leave direct connections alone.
 */
function cleanConnectionString(cs) {
  try {
    const url = new URL(cs);
    url.searchParams.delete("channel_binding");
    url.searchParams.set("statement_timeout", "30000");
    url.searchParams.set("lock_timeout", "5000");
    url.searchParams.set("idle_in_transaction_session_timeout", "10000");
    if (url.hostname.includes("-pooler.")) {
      url.searchParams.set("sslmode", "require");
    }
    return url.toString();
  } catch {
    return cs;
  }
}

const connectionString = cleanConnectionString(rawConnectionString);

const connectionTimeoutMillis = Math.min(
  parseInt(
    process.env.POSTGRES_CONNECTION_TIMEOUT ||
      process.env.DATABASE_POOL_CONNECTION_TIMEOUT ||
      "30000",
    10
  ),
  60000
);

const poolConfig = {
  connectionString,
  max: parseInt(process.env.DATABASE_POOL_MAX || "3", 10),
  idleTimeoutMillis: parseInt(
    process.env.DATABASE_POOL_IDLE_TIMEOUT || "10000",
    10
  ),
  connectionTimeoutMillis,
  keepAlive: true,
  keepAliveInitialDelayMillis: 5000,
  allowExitOnIdle: false,
  ssl: { rejectUnauthorized: false },
};

const pool = globalForPrisma.pool ?? new pg.Pool(poolConfig);

const MAX_DB_RETRIES = 1;
const BASE_DB_RETRY_DELAY_MS = 5000;

async function withDbRetry(fn, retries = MAX_DB_RETRIES) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const message = (error && error.message) || "";
      const retryable =
        /connection terminated|connection timeout|ECONNREFUSED|ETIMEDOUT|connection reset|natural断连/i.test(
          message
        );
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
    pool.on("error", (err) => {
      logger.error({ err }, "Postgres pool error");
    });
  }
} catch (e) {
  try {
    logger.warn({ err: e }, "Failed to attach pool error listener");
  } catch {}
}

const adapter = globalForPrisma.adapter ?? new PrismaPg(pool);

const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
  globalForPrisma.pool = pool;
}

export default prisma;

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
if (process.env.MONITOR_DB_QUERIES === 'true') {
  try {
    prisma.$on('query', (e) => {
      try {
        logger.info({ query: e.query, params: e.params, duration: e.duration }, 'prisma.query');
      } catch (err) {
        logger.warn({ err }, 'Failed to log prisma query');
      }
    });
  } catch (err) {
    logger.warn({ err }, 'Prisma query logging not available');
  }
}

export { withDbRetry };
