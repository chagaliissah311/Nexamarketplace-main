import 'dotenv/config';
import prisma from './lib/prisma.js';
const rows = await prisma.$queryRaw`select current_database() as db, current_user as user, current_schema() as schema`;
console.log(JSON.stringify(rows));
const tables = await prisma.$queryRaw`select table_name from information_schema.tables where table_schema='public' order by table_name`;
console.log(JSON.stringify(tables.slice(0, 20)));
await prisma.$disconnect();
