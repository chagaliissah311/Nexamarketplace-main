const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
require('dotenv').config();

// Use a global variable to maintain a single instance of Prisma Client
// to prevent "too many connections" errors during hot-reloads in dev.
// In plain JS we avoid TypeScript assertions — attach prisma to globalThis.
const globalForPrisma = globalThis;

// Create the PostgreSQL adapter
const adapter = globalForPrisma.adapter ?? new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});

// Instantiate PrismaClient with the adapter
const prisma = globalForPrisma.prisma ?? new PrismaClient({ adapter });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
  globalForPrisma.adapter = adapter;
}

module.exports = { db: prisma };