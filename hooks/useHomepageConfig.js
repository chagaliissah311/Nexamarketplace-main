'use client'
import { useState, useEffect } from 'react'
import { sanitizeHomepageConfig } from '@/lib/homepageConfig'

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

export function useHomepageConfig(options = {}) {
  const { enabled = true } = options
  const [config, setConfig] = useState(null)
  const [useFallback, setUseFallback] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!enabled) {
      setConfig(null)
      setUseFallback(false)
      setLoading(false)
      return undefined
    }

    let cancelled = false

    const cached = sessionStorage.getItem(SESSION_KEY)
    if (cached) {
      try {
        const parsed = sanitizeHomepageConfig(JSON.parse(cached))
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
        const safeData = sanitizeHomepageConfig(data)
        if (safeData) {
          try {
            sessionStorage.setItem(SESSION_KEY, JSON.stringify(safeData))
          } catch {}
          setConfig(safeData)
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
  }, [enabled])

  return { config, useFallback, loading }
}
