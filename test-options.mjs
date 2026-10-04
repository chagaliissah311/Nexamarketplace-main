import { Client } from 'pg'

const PGBOUNCER_URL = process.env.PGBOUNCER_URL

if (!PGBOUNCER_URL) {
  throw new Error('PGBOUNCER_URL is required')
}

async function main() {
  const client = new Client({ connectionString: PGBOUNCER_URL })
  try {
    await client.connect()
    const result = await client.query('SELECT 1')
    console.log('OK:', result.rows)
    await client.end()
  } catch (e) {
    console.error('FAIL code:', e.code)
    console.error('FAIL message:', e.message)
    console.error('FAIL full:', e)
    process.exit(1)
  }
}

main()
