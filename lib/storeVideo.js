import { getYouTubeEmbedUrl } from './youtube.js'

export const STORE_VIDEO_HELP = 'Use a YouTube video link or a direct HTTPS link to an MP4 or WebM video.'

export function parseStoreVideo(value) {
  if (typeof value !== 'string' || value.length > 2048) return null
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return null
    const embedUrl = getYouTubeEmbedUrl(url.href)
    if (embedUrl) return { url: url.href, src: embedUrl, type: 'youtube' }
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
