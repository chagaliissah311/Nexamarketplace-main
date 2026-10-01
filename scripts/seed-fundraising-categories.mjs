import 'dotenv/config';
import pg from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const { Pool } = pg;
const connectionString = process.env.DATABASE_URL || process.env.DIRECT_URL;

if (!connectionString) {
  throw new Error('Missing DATABASE_URL or DIRECT_URL in the current environment. Export the Neon connection string before running this script.');
}

const pool = new Pool({
  connectionString,
  ssl: connectionString.includes('localhost') || connectionString.includes('127.0.0.1') ? false : { rejectUnauthorized: true },
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const categories = [
  { id: 'health', name: 'Health', slug: 'health', description: 'Health and medical support' },
  { id: 'education', name: 'Education', slug: 'education', description: 'Education and school support' },
  { id: 'emergency', name: 'Emergency', slug: 'emergency', description: 'Emergency and urgent support' },
  { id: 'community', name: 'Community', slug: 'community', description: 'Community-led projects' },
  { id: 'environment', name: 'Environment', slug: 'environment', description: 'Environment and climate action' },
  { id: 'livelihoods', name: 'Livelihoods', slug: 'livelihoods', description: 'Income and livelihoods support' },
];

async function main() {
  for (const category of categories) {
    await prisma.campaignCategory.upsert({
      where: { id: category.id },
      update: {
        name: category.name,
        slug: category.slug,
        description: category.description,
        isActive: true,
      },
      create: {
        id: category.id,
        name: category.name,
        slug: category.slug,
        description: category.description,
        isActive: true,
      },
    });
  }

  const rows = await prisma.campaignCategory.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' },
    select: { id: true, name: true, slug: true },
  });

  console.log('Fundraising categories seeded:', rows.map((row) => row.name).join(', '));
}

try {
  await main();
} catch (error) {
  console.error('Failed to seed fundraising categories. Run `npx prisma db push` first so the CampaignCategory table exists.');
  console.error(error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
