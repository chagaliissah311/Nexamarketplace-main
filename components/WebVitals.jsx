'use client'

import { useReportWebVitals } from 'next/web-vitals'

const endpoint = '/api/web-vitals'
let sampled

function shouldReport() {
  if (sampled === undefined) {
    const configured = Number(process.env.NEXT_PUBLIC_WEB_VITALS_SAMPLE_RATE ?? '0.1')
    const rate = Number.isFinite(configured) ? Math.min(1, Math.max(0, configured)) : 0.1
    sampled = Math.random() < rate
  }
  return sampled
}

function reportMetric(metric) {
  if (!shouldReport()) return
  const payload = JSON.stringify({
    id: metric.id,
    name: metric.name,
    value: metric.value,
    rating: metric.rating,
    delta: metric.delta,
    navigationType: metric.navigationType,
    path: window.location.pathname,
  })

  if (navigator.sendBeacon) {
    if (navigator.sendBeacon(endpoint, new Blob([payload], { type: 'application/json' }))) return
  }

  fetch(endpoint, {
    method: 'POST',
    body: payload,
    headers: { 'Content-Type': 'application/json' },
    keepalive: true,
  }).catch(() => {})
}

export default function WebVitals() {
  useReportWebVitals(reportMetric)
  return null
}
