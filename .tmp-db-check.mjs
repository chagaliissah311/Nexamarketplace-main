import 'dotenv/config';
import pg from 'pg';
const { Pool } = pg;
const pool = new Pool({ connectionString: process.env.DATABASE_URL || process.env.DIRECT_URL, ssl: { rejectUnauthorized: false } });
try {
  const result = await pool.query(`SELECT COUNT(*)::int AS unpaid_mpesa_orders FROM "Order" WHERE "isPaid" = false AND "paymentMethod" = 'MPESA'`);
  console.log(JSON.stringify({ unpaidMpesaOrders: Number(result.rows[0].unpaid_mpesa_orders) }));
} catch (error) {
  console.error('DB_CHECK_FAILED');
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
