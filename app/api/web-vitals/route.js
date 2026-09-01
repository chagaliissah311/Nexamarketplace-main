import { NextResponse } from 'next/server'
import logger from '@/lib/logger'

const metricNames = new Set(['CLS', 'FCP', 'FID', 'INP', 'LCP', 'TTFB'])
const log = logger.child({ route: '/api/web-vitals' })

export async function POST(request) {
  let payload
  try {
    payload = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const name = String(payload?.name || '')
  const value = Number(payload?.value)
  if (!metricNames.has(name) || !Number.isFinite(value) || value < 0) {
    return NextResponse.json({ error: 'Invalid metric' }, { status: 400 })
  }

  log.info({
    metric: {
      id: String(payload.id || '').slice(0, 128),
      name,
      value,
      delta: Number.isFinite(Number(payload.delta)) ? Number(payload.delta) : null,
      rating: ['good', 'needs-improvement', 'poor'].includes(payload.rating) ? payload.rating : null,
      navigationType: String(payload.navigationType || '').slice(0, 64),
      path: String(payload.path || '/').slice(0, 512),
    },
  }, 'web-vital')

  return new NextResponse(null, { status: 204 })
}
