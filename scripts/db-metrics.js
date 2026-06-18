import prisma, { getPoolStats } from '../lib/prisma.js';

async function main() {
  console.log('Prisma pool stats:');
  console.log(getPoolStats());
  // Optionally run a lightweight query to verify connectivity
  try {
    const res = await prisma.$queryRaw`SELECT 1 as result`;
    console.log('DB ping ok', res[0]);
  } catch (e) {
    console.error('DB ping failed', e.message || e);
    process.exitCode = 2;
  } finally {
    await prisma.$disconnect();
  }
}

main();
