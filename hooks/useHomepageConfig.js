'use client'
import { useState, useEffect } from 'react'

const HOME_API = '/api/homepage'
const SESSION_KEY = 'nexa:homepage:config:v1'

let sharedPromise = null

async function fetchJson(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const text = await res.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

export function useHomepageConfig() {
  const [config, setConfig] = useState(null)
  const [useFallback, setUseFallback] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false

    const cached = sessionStorage.getItem(SESSION_KEY)
    if (cached) {
      try {
        const parsed = JSON.parse(cached)
        if (!cancelled) {
          setConfig(parsed)
          setUseFallback(false)
          setLoading(false)
        }
        return
      } catch {}
    }

    if (!sharedPromise) {
      sharedPromise = fetchJson(HOME_API, { next: { revalidate: 300 } })
    }

    sharedPromise
      .then((data) => {
        if (cancelled) return
        if (data) {
          try {
            sessionStorage.setItem(SESSION_KEY, JSON.stringify(data))
          } catch {}
          setConfig(data)
          setUseFallback(false)
        } else {
          setUseFallback(true)
        }
        setLoading(false)
      })
      .catch(() => {
        if (!cancelled) {
          setUseFallback(true)
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [])

  return { config, useFallback, loading }
}
