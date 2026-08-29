import process from 'node:process'

const baseUrl = process.env.HEALTHCHECK_BASE_URL
if (!baseUrl) throw new Error('HEALTHCHECK_BASE_URL is required')
const timeoutMs = Number(process.env.HEALTHCHECK_TIMEOUT_MS || 10000)
const controller = new AbortController()
const timer = setTimeout(() => controller.abort(), timeoutMs)
let failure = null
try {
  const startedAt = Date.now()
  const response = await fetch(new URL('/api/health', baseUrl), { signal: controller.signal, headers: { accept: 'application/json' } })
  const payload = await response.json().catch(() => ({}))
  const latencyMs = Date.now() - startedAt
  if (!response.ok || !['healthy', 'ok'].includes(String(payload.status || '').toLowerCase())) failure = `Health check failed (${response.status}): ${JSON.stringify(payload)}`
  if (latencyMs > Number(process.env.HEALTHCHECK_MAX_LATENCY_MS || 3000)) failure = `Health latency ${latencyMs}ms exceeded threshold`
  if (!failure) console.log(JSON.stringify({ status: 'healthy', latencyMs, checkedAt: new Date().toISOString() }))
} catch (error) {
  failure = error.name === 'AbortError' ? `Health check timed out after ${timeoutMs}ms` : error.message
} finally {
  clearTimeout(timer)
}
if (failure) {
  const webhook = process.env.ALERT_WEBHOOK_URL
  if (webhook) await fetch(webhook, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: `NexaAfriqa production alert: ${failure}` }) }).catch(() => null)
  throw new Error(failure)
}
