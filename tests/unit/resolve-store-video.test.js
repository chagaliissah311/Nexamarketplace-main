import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
let resolveStoreVideo
beforeEach(async () => {
  vi.resetModules()
  ;({ resolveStoreVideo } = await import('@/lib/resolveStoreVideo'))
})
import { normalizeStoreVideoInput } from '@/lib/storeVideo'

const short = 'https://vt.tiktok.com/ZSbgWdUT8/'
const full = 'https://www.tiktok.com/@chisway_/video/7693979669753810184'
const redirect = location => new Response(null, { status: 302, headers: { location } })
afterEach(() => vi.unstubAllGlobals())

describe('TikTok share links', () => {
  it('shares concurrent requests and reuses successful resolutions', async () => {
    const fetchMock = vi.fn().mockResolvedValue(redirect(full))
    vi.stubGlobal('fetch', fetchMock)
    expect(await Promise.all([resolveStoreVideo(short), resolveStoreVideo(short)])).toEqual([full, full])
    expect(await resolveStoreVideo(short)).toBe(full)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it('retries failures instead of caching them', async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error('timeout')).mockResolvedValue(redirect(full))
    vi.stubGlobal('fetch', fetchMock)
    await expect(resolveStoreVideo(short)).rejects.toThrow('Try again')
    expect(await resolveStoreVideo(short)).toBe(full)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
  it('expires successful resolutions after one hour', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(0)
    const fetchMock = vi.fn().mockResolvedValue(redirect(full))
    vi.stubGlobal('fetch', fetchMock)
    try {
      await resolveStoreVideo(short)
      now.mockReturnValue(3600001)
      await resolveStoreVideo(short)
      expect(fetchMock).toHaveBeenCalledTimes(2)
    } finally { now.mockRestore() }
  })
  it.each([short, 'https://vm.tiktok.com/ABC123/', 'https://www.tiktok.com/t/ABC123/'])('accepts share input %s', url => {
    expect(normalizeStoreVideoInput(url)).toBe(url)
  })
  it('resolves share links to playable TikTok URLs', async () => {
    const fetchMock = vi.fn().mockResolvedValue(redirect(full))
    vi.stubGlobal('fetch', fetchMock)
    expect(await resolveStoreVideo(short)).toBe(full)
    expect(fetchMock).toHaveBeenCalledWith(short, expect.objectContaining({ redirect: 'manual', cache: 'no-store', signal: expect.anything() }))
  })
  it('follows another recognized share URL', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(redirect('https://vm.tiktok.com/ABC123/')).mockResolvedValueOnce(redirect(full)))
    expect(await resolveStoreVideo(short)).toBe(full)
  })
  it.each(['http://127.0.0.1/private', 'https://www.tiktok.com.evil.test/video', 'https://user:pass@vt.tiktok.com/ABC/', 'https://example.com/demo.mp4'])('never follows unsafe redirects to %s', async destination => {
    const fetchMock = vi.fn().mockResolvedValue(redirect(destination))
    vi.stubGlobal('fetch', fetchMock)
    await expect(resolveStoreVideo(short)).rejects.toThrow('Unable to resolve')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it('limits redirect loops', async () => {
    const fetchMock = vi.fn().mockResolvedValue(redirect(short))
    vi.stubGlobal('fetch', fetchMock)
    await expect(resolveStoreVideo(short)).rejects.toThrow('Unable to resolve')
    expect(fetchMock).toHaveBeenCalledTimes(5)
  })
  it('handles a timeout or unavailable TikTok', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('timeout')))
    await expect(resolveStoreVideo(short)).rejects.toThrow('Try again')
  })
  it('rejects a share link that does not redirect to a video', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 200 })))
    await expect(resolveStoreVideo(short)).rejects.toThrow('Unable to resolve')
  })
  it('does not fetch full video URLs', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect(await resolveStoreVideo(full)).toBe(full)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
