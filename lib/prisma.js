import { PrismaClient } from "@prisma/client";

// Maintain global singleton behavior to prevent open connection pool leaks during dev reloads
const globalForPrisma = globalThis;

const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export default prisma;