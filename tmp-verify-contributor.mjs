import dotenv from 'dotenv';
dotenv.config();

import prisma from './lib/prisma.js';

async function main() {
  const [profiles, applications, contributions, downloads] = await Promise.all([
    prisma.contributorProfile.count(),
    prisma.contributorApplication.count(),
    prisma.contribution.count(),
    prisma.contributionDownload.count(),
  ]);

  console.log(JSON.stringify({ profiles, applications, contributions, downloads }, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
