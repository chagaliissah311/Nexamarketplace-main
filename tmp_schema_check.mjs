import 'dotenv/config';
import pg from 'pg';
const { Client } = pg;
const conn = process.env.DATABASE_URL || process.env.DIRECT_URL;
if (!conn) {
  console.error('NO_DB_URL');
  process.exit(1);
}
const client = new Client({ connectionString: conn, ssl: { rejectUnauthorized: false } });
try {
  await client.connect();
  const q = `SELECT table_name, column_name, data_type, is_nullable, column_default
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name IN ('Event', 'Ticket', 'AccessGrant', 'Order', 'Coupon', 'Store')
    ORDER BY table_name, ordinal_position;`;
  const res = await client.query(q);
  console.log(JSON.stringify(res.rows, null, 2));
} catch (err) {
  console.error('QUERY_ERROR');
  console.error(err);
  process.exitCode = 1;
} finally {
  await client.end();
}
