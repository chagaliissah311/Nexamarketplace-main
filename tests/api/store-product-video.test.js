import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ auth: vi.fn(), store: vi.fn(), publish: vi.fn() }))
vi.mock('@clerk/nextjs/server', () => ({ auth: mocks.auth }))
vi.mock('@/lib/redisRateLimiter', () => ({ checkRateLimit: vi.fn().mockResolvedValue({ allowed: true }) }))
vi.mock('@/lib/logger', () => ({ default: { child: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }) } }))
vi.mock('@/lib/cache', () => ({ invalidateCacheTag: vi.fn() }))
vi.mock('@/modules/entertainment/index.js', () => ({ createEventForProduct: vi.fn() }))
vi.mock('@/modules/catalog/index.js', () => ({ publishListing: mocks.publish }))
vi.mock('@/modules/stores/index.js', () => ({ findApprovedStoreForOwner: mocks.store }))
let POST

const request = videoPreviews => new Request('https://example.test/api/store/product', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name: 'Dance', description: 'Dance lesson', category: 'DANCE', price: 100, images: [], videoPreviews }),
})
afterEach(() => vi.unstubAllGlobals())

beforeEach(async () => {
  vi.resetModules()
  ;({ POST } = await import('@/app/api/store/product/route.js'))
  vi.clearAllMocks()
  mocks.auth.mockResolvedValue({ userId: 'owner' })
  mocks.store.mockResolvedValue({ id: 'store' })
  mocks.publish.mockResolvedValue({ id: 'product' })
})

describe('vendor video publishing', () => {
  it('resolves a share link before saving', async () => {
    const full = 'https://www.tiktok.com/@chisway_/video/7693979669753810184'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 302, headers: { location: full } })))
    expect((await POST(request(['https://vt.tiktok.com/ZSbgWdUT8/']))).status).toBe(201)
    expect(mocks.publish).toHaveBeenCalledWith({ id: 'store' }, expect.objectContaining({ videoPreviewUrl: full, videoPreviews: [full] }))
  })
  it('does not publish when share link resolution fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('timeout')))
    expect((await POST(request(['https://vt.tiktok.com/ZSbgWdUT8/']))).status).toBe(422)
    expect(mocks.publish).not.toHaveBeenCalled()
  })
  it('does not resolve share links for unapproved vendors', async () => {
    mocks.store.mockResolvedValue(null)
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect((await POST(request(['https://vt.tiktok.com/ZSbgWdUT8/']))).status).toBe(403)
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it('persists TikTok video URLs in the existing product fields', async () => {
    const url = 'https://www.tiktok.com/@scout2015/video/6718335390845095173'
    expect((await POST(request([url]))).status).toBe(201)
    expect(mocks.publish).toHaveBeenCalledWith({ id: 'store' }, expect.objectContaining({ videoPreviewUrl: url, videoPreviews: [url] }))
  })
  it('persists a normalized video link on the owner’s product', async () => {
    expect((await POST(request([' https://youtu.be/dQw4w9WgXcQ ']))).status).toBe(201)
    expect(mocks.store).toHaveBeenCalledWith('owner')
    expect(mocks.publish).toHaveBeenCalledWith({ id: 'store' }, expect.objectContaining({ videoPreviews: ['https://youtu.be/dQw4w9WgXcQ'], videoPreviewUrl: 'https://youtu.be/dQw4w9WgXcQ' }))
  })
  it.each([['javascript:alert(1)'], ['https://example.com/page'], ['https://example.com/a.mp4', 'https://example.com/b.mp4'], 'https://example.com/a.mp4'].map(value => ({ value })))('rejects invalid video payload $value', async ({ value }) => {
    expect((await POST(request(value))).status).toBe(400)
    expect(mocks.publish).not.toHaveBeenCalled()
  })
  it('requires an approved store', async () => {
    mocks.store.mockResolvedValue(null)
    expect((await POST(request(['https://example.com/a.mp4']))).status).toBe(403)
    expect(mocks.publish).not.toHaveBeenCalled()
  })
})
