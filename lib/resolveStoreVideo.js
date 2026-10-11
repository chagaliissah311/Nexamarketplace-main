import { getTikTokShortUrl, parseStoreVideo } from './storeVideo.js'

const RESOLVE_ERROR = 'Unable to resolve this TikTok share link. Try again or paste the full TikTok video URL.'
const resolutions = new Map()
const CACHE_TTL = 60 * 60 * 1000
const CACHE_LIMIT = 200

// Only request recognized TikTok share URLs, and inspect every redirect before
// following it. Never fetch arbitrary destinations supplied by a redirect.
export async function resolveStoreVideo(value) {
  const video = parseStoreVideo(value)
  if (video) return video.url
  const current = getTikTokShortUrl(value)
  if (!current) throw new Error(RESOLVE_ERROR)
  const cached = resolutions.get(current)
  if (cached && cached.expiresAt > Date.now()) return cached.promise
  const entry = { expiresAt: Date.now() + CACHE_TTL }
  entry.promise = followTikTokRedirects(current).catch(error => {
    if (resolutions.get(current) === entry) resolutions.delete(current)
    throw error
  })
  resolutions.delete(current)
  if (resolutions.size >= CACHE_LIMIT) resolutions.delete(resolutions.keys().next().value)
  resolutions.set(current, entry)
  return entry.promise
}

async function followTikTokRedirects(current) {
  const signal = AbortSignal.timeout(8000)
  try {
    for (let hop = 0; hop < 5; hop += 1) {
      const response = await fetch(current, { redirect: 'manual', signal, cache: 'no-store' })
      const location = response.headers.get('location')
      await response.body?.cancel()
      if (![301, 302, 303, 307, 308].includes(response.status) || !location) break
      const next = new URL(location, current).href
      const resolved = parseStoreVideo(next)
      if (resolved?.type === 'tiktok') return resolved.url
      current = getTikTokShortUrl(next)
      if (!current) break
    }
  } catch {
    throw new Error(RESOLVE_ERROR)
  }
  throw new Error(RESOLVE_ERROR)
}
