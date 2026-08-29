import { discoverCoreTables, probeDatabase, readDatabasePoolStats } from "./operations.repository.js";
import { isDbConnectionError } from "@/lib/prisma";

export async function checkDatabaseConnection() {
  const started = Date.now();
  await probeDatabase();
  return { status: "up", durationMs: Date.now() - started };
}

export async function checkCoreSchema() {
  const rows = await discoverCoreTables();
  return { status: rows.length === 5 ? "ok" : "partial", tablesFound: rows.map((row) => row.table_name) };
}

export function getDatabasePoolStats() {
  return readDatabasePoolStats() || { totalCount: 0, idleCount: 0, waitingCount: 0 };
}

export function getRuntimeMetrics() {
  return { pool: getDatabasePoolStats(), uptime: process.uptime(), memory: process.memoryUsage() };
}

export function isDatabaseConnectionError(error) { return isDbConnectionError(error); }
