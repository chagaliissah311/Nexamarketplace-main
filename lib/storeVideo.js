import { getYouTubeEmbedUrl } from './youtube.js'

export const STORE_VIDEO_HELP = 'Use a YouTube or TikTok video link (including vt.tiktok.com and vm.tiktok.com share links), or a direct HTTPS MP4/WebM link.'

export function getTikTokShortUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return null
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
    const shortHost = ['vt.tiktok.com', 'vm.tiktok.com'].includes(url.hostname)
    const sharePath = ['www.tiktok.com', 'tiktok.com'].includes(url.hostname) && /^\/t\/[a-zA-Z0-9]+\/?$/.test(url.pathname)
    return (shortHost && /^\/[a-zA-Z0-9]+\/?$/.test(url.pathname)) || sharePath ? url.href : null
  } catch {
    return null
  }
}

export function normalizeStoreVideoInput(value) {
  return parseStoreVideo(value)?.url || getTikTokShortUrl(value)
}

export function parseStoreVideo(value) {
  if (typeof value !== 'string' || value.length > 2048) return null
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return null
    const embedUrl = getYouTubeEmbedUrl(url.href)
    if (embedUrl) return { url: url.href, src: embedUrl, type: 'youtube' }
    if (['www.tiktok.com', 'tiktok.com', 'm.tiktok.com'].includes(url.hostname)) {
      const videoId = url.pathname.match(/^\/@[^/]+\/video\/(\d{15,25})\/?$/)?.[1]
      if (!videoId) return null
      return { url: url.href, src: `https://www.tiktok.com/player/v1/${videoId}?autoplay=0`, type: 'tiktok' }
    }
    if (/\.(mp4|webm)$/i.test(url.pathname)) return { url: url.href, src: url.href, type: 'video' }
    return null
  } catch {
    return null
  }
}

export function getProductVideos(product) {
  return [...new Set([...(product.videoPreviews || []), product.videoPreviewUrl].filter(Boolean))]
    .map(parseStoreVideo).filter(Boolean)
}
