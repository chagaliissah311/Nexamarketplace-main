import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { env } from "process";

// Maintain global singleton behavior to prevent open connection pool leaks during dev reloads
const globalForPrisma = globalThis;

// Create the PostgreSQL adapter
const adapter = globalForPrisma.adapter ?? new PrismaPg({
  connectionString: env.DATABASE_URL,
});

// Instantiate PrismaClient with the adapter
const prisma = globalForPrisma.prisma ?? new PrismaClient({ adapter });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
  globalForPrisma.adapter = adapter;
}

export default prisma;