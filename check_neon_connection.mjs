import "dotenv/config";
import pg from "pg";
const { Client } = pg;
const databaseUrl = process.env.DATABASE_URL || process.env.DIRECT_URL;
if (!databaseUrl) {
  console.error("No DATABASE_URL or DIRECT_URL set.");
  process.exit(1);
}
const url = new URL(databaseUrl.replace(/\"/g, ""));
console.log(`Connecting to ${url.hostname}:${url.port}/${url.pathname.slice(1)}`);
const client = new Client({ connectionString: databaseUrl });
try {
  await client.connect();
  const version = await client.query("SELECT version() AS version");
  const dbname = await client.query("SELECT current_database() AS db");
  console.log(`Database: ${dbname.rows[0].db}`);
  console.log(`Version: ${version.rows[0].version}`);
  for (const table of [
    "Institution",
    "Course",
    "CourseUnit",
    "InstitutionDocument",
  ]) {
    try {
      const count = await client.query(`SELECT COUNT(*) AS cnt FROM public.\"${table}\"`);
      console.log(`${table}: ${count.rows[0].cnt}`);
    } catch (err) {
      console.log(`${table}: ERROR ${err.message}`);
    }
  }
  const totalTables = await client.query("SELECT count(*) AS cnt FROM information_schema.tables WHERE table_schema='public'");
  console.log(`Total public tables: ${totalTables.rows[0].cnt}`);
} catch (err) {
  console.error("ERROR", err.message);
  process.exit(1);
} finally {
  await client.end();
}
