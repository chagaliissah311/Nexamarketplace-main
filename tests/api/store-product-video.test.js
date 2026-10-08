import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ auth: vi.fn(), store: vi.fn(), publish: vi.fn() }))
vi.mock('@clerk/nextjs/server', () => ({ auth: mocks.auth }))
vi.mock('@/lib/redisRateLimiter', () => ({ checkRateLimit: vi.fn().mockResolvedValue({ allowed: true }) }))
vi.mock('@/lib/logger', () => ({ default: { child: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }) } }))
vi.mock('@/lib/cache', () => ({ invalidateCacheTag: vi.fn() }))
vi.mock('@/modules/entertainment/index.js', () => ({ createEventForProduct: vi.fn() }))
vi.mock('@/modules/catalog/index.js', () => ({ publishListing: mocks.publish }))
vi.mock('@/modules/stores/index.js', () => ({ findApprovedStoreForOwner: mocks.store }))
import { POST } from '@/app/api/store/product/route.js'

const request = videoPreviews => new Request('https://example.test/api/store/product', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name: 'Dance', description: 'Dance lesson', category: 'DANCE', price: 100, images: [], videoPreviews }),
})

beforeEach(() => {
  vi.clearAllMocks()
  mocks.auth.mockResolvedValue({ userId: 'owner' })
  mocks.store.mockResolvedValue({ id: 'store' })
  mocks.publish.mockResolvedValue({ id: 'product' })
})

describe('vendor video publishing', () => {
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
