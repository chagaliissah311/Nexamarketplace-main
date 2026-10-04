import { Client } from 'pg'

const PGBOUNCER_URL = process.argv[2] || process.env.PGBOUNCER_URL
const CONCURRENT_CLIENTS = parseInt(process.argv[3] || '50', 10)
const DURATION_MS = parseInt(process.argv[4] || '30000', 10)

if (!PGBOUNCER_URL) {
  throw new Error('Pass a connection URL as the first argument or set PGBOUNCER_URL')
}

let completed = 0
let errors = 0
const startTime = Date.now()

async function runClient(id) {
  const client = new Client({ connectionString: PGBOUNCER_URL })
  await client.connect()
  const endTime = startTime + DURATION_MS

  while (Date.now() < endTime) {
    try {
      await client.query('SELECT 1')
      completed++
    } catch (err) {
      errors++
      if (err.code === '57P01' || err.code === '57P02') {
        console.log(`Client ${id} disconnected by pgbouncer (${err.code}), reconnecting...`)
        try { await client.end() } catch (_) {}
        await client.connect()
      } else {
        console.log(`Client ${id} error:`, err.code, err.message)
      }
    }
  }

  try { await client.end() } catch (_) {}
  console.log(`Client ${id} finished`)
}

async function main() {
  console.log(`Starting ${CONCURRENT_CLIENTS} clients for ${DURATION_MS}ms`)
  const interval = setInterval(() => {
    const elapsed = Date.now() - startTime
    const qps = (completed / (elapsed / 1000)).toFixed(1)
    console.log(`Elapsed: ${(elapsed / 1000).toFixed(1)}s | Queries: ${completed} | QPS: ${qps} | Errors: ${errors}`)
  }, 5000)

  const clients = []
  for (let i = 0; i < CONCURRENT_CLIENTS; i++) {
    clients.push(runClient(i))
  }

  await Promise.all(clients)
  clearInterval(interval)

  const totalTime = (Date.now() - startTime) / 1000
  const qps = (completed / totalTime).toFixed(1)
  console.log(`\nDone. Total queries: ${completed} | Total time: ${totalTime.toFixed(1)}s | QPS: ${qps} | Errors: ${errors}`)
  process.exit(errors > 0 ? 1 : 0)
}

main().catch((err) => {
  console.error('Fatal:', err)
  process.exit(1)
})
