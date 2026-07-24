const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
prisma.$queryRawUnsafe('SELECT typname FROM pg_type WHERE typnamespace = (SELECT oid FROM pg_namespace WHERE nspname = \'public\') AND typname = \'ContributorRole\';')
  .then(r => { console.log('Found types:', r); process.exit(0); })
  .catch(e => { console.error('Error:', e.message); process.exit(1); });
