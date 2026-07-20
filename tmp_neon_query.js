const fs = require('fs');
const { Client } = require('pg');
const env = fs.readFileSync('.env', 'utf8');
const match = env.match(/^DATABASE_URL="?(.*?)"?$/m);
if (!match) {
  console.error('DATABASE_URL not found in .env');
  process.exit(1);
}
const client = new Client({ connectionString: match[1] });
(async () => {
  try {
    await client.connect();
    const tables = await client.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name;");
    if (tables.rows.length === 0) {
      console.log('No public tables found.');
    } else {
      console.log('Public tables found:', tables.rows.map(r => r.table_name).join(', '));
      for (const { table_name } of tables.rows) {
        const res = await client.query(`SELECT COUNT(*) AS count FROM public.\"${table_name}\"`);
        console.log(`${table_name}: ${res.rows[0].count}`);
      }
    }
  } catch (err) {
    console.error('ERROR', err.message);
  } finally {
    await client.end();
  }
})();
