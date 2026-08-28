import prisma, { getPoolStats } from "@/lib/prisma";

export function probeDatabase() { return prisma.$queryRaw`SELECT 1`; }
export function discoverCoreTables() {
  return prisma.$queryRaw`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
    AND table_name IN ('Order', 'Product', 'Store', 'User', 'invoice_counters')
    ORDER BY table_name
  `;
}
export function readDatabasePoolStats() { return getPoolStats(); }
