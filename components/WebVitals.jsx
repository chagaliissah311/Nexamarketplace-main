'use client'

import { useReportWebVitals } from 'next/web-vitals'

const endpoint = '/api/web-vitals'

function reportMetric(metric) {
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
    navigator.sendBeacon(endpoint, new Blob([payload], { type: 'application/json' }))
    return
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
