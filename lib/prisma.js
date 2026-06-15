import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg"; // Ensure you are importing pg or your specific pool driver

const globalForPrisma = globalThis;

// 1. Guard against empty string crashes during build phase
const connectionString = process.env.DATABASE_URL || "postgres://dummy:dummy@localhost:5432/dummy";

// 2. Initialize the pool driver safely
const pool = globalForPrisma.pool ?? new pg.Pool({ connectionString });

const adapter = globalForPrisma.adapter ?? new PrismaPg(pool);

const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
  globalForPrisma.adapter = adapter;
  globalForPrisma.pool = pool;
}

export default prisma;
