import { PrismaClient } from '@prisma/client';

// Use a global variable to maintain a single instance of Prisma Client
// to prevent "too many connections" errors during hot-reloads in dev.
// In plain JS we avoid TypeScript assertions — attach prisma to globalThis.
const globalForPrisma = globalThis;

// Instantiate the standard Prisma Client
const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export const db = prisma;