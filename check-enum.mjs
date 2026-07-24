import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
const result = await prisma.$queryRawUnsafe(`
  SELECT typname 
  FROM pg_type 
  WHERE typnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public') 
    AND typname = 'ContributorRole';
`);
console.log('Result:', result);
await prisma.$disconnect();
