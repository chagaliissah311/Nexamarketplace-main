import { describe, expect, it } from 'vitest'
import { getProductVideos, parseStoreVideo } from '@/lib/storeVideo'

describe('store video links', () => {
  it('embeds full TikTok video links and preserves the numeric ID', () => {
    const url = 'https://www.tiktok.com/@scout2015/video/6718335390845095173?lang=en'
    expect(parseStoreVideo(url)).toEqual({ url, type: 'tiktok', src: 'https://www.tiktok.com/player/v1/6718335390845095173?autoplay=0' })
  })
  it.each(['https://www.tiktok.com.evil.test/@user/video/6718335390845095173', 'https://www.tiktok.com/@user', 'https://www.tiktok.com/@user/video/invalid', 'https://vm.tiktok.com/abc/'])('rejects unembeddable TikTok links %s', value => {
    expect(parseStoreVideo(value)).toBeNull()
  })
  it('converts YouTube links to the allowed privacy embed host', () => {
    expect(parseStoreVideo(' https://youtu.be/dQw4w9WgXcQ ')).toEqual({
      url: 'https://youtu.be/dQw4w9WgXcQ', type: 'youtube', src: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    })
  })
  it('preserves signed HTTPS video URLs', () => {
    expect(parseStoreVideo('https://cdn.example.com/demo.mp4?signature=test')?.src).toBe('https://cdn.example.com/demo.mp4?signature=test')
    expect(parseStoreVideo('https://cdn.example.com/demo.webm')?.type).toBe('video')
  })
  it.each(['javascript:alert(1)', 'http://example.com/video.mp4', 'https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ', 'https://example.com/page', 'https://user:password@example.com/demo.mp4', 'https://youtube.com/watch?v=invalid', {}, null])('rejects unsupported or unsafe input %s', value => {
    expect(parseStoreVideo(value)).toBeNull()
  })
  it('deduplicates legacy and array fields and filters unsupported links', () => {
    expect(getProductVideos({ videoPreviewUrl: 'https://example.com/a.mp4', videoPreviews: ['https://example.com/a.mp4', 'javascript:alert(1)'] })).toHaveLength(1)
  })
})
