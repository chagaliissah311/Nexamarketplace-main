// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => {
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = 'test'
  return { auth: vi.fn(), clerk: vi.fn(), limit: vi.fn() }
})
vi.mock('@clerk/nextjs/server', () => ({
  clerkMiddleware: (handler: Function) => (req: NextRequest) => {
    mocks.clerk()
    return handler(mocks.auth, req)
  },
}))
vi.mock('@/lib/redisRateLimiter', () => ({ checkRateLimit: mocks.limit }))
vi.mock('../lib/logger', () => ({ default: { debug: vi.fn(), warn: vi.fn(), error: vi.fn() } }))
import proxy from '../proxy'

beforeEach(() => {
  vi.clearAllMocks()
  mocks.auth.mockResolvedValue({ userId: null })
  mocks.limit.mockResolvedValue({ allowed: true })
})

describe('public read proxy optimization', () => {
  it('allows physical ticket public pages without Clerk middleware', async () => {
    const res = await proxy(new NextRequest('https://nexaafriqa.com/t/CGT-ABCD-EFGH'), {} as any)
    if (!(res instanceof Response)) throw new Error('Expected a proxy response')
    expect(mocks.clerk).not.toHaveBeenCalled()
  })
  it.each(['/api/products', '/api/homepage'])('skips Clerk for %s reads but retains rate limiting and CORS', async (path) => {
    const res = await proxy(new NextRequest(`https://nexaafriqa.com${path}`, {
      headers: { origin: 'https://nexaafriqa.com' },
    }), {} as any)
    if (!(res instanceof Response)) throw new Error('Expected a proxy response')
    expect(mocks.clerk).not.toHaveBeenCalled()
    expect(mocks.limit).toHaveBeenCalled()
    expect(res.headers.get('vary')).toContain('Origin')
    expect(res.headers.get('access-control-allow-origin')).toBe('https://nexaafriqa.com')
  })
  it('retains Clerk and CSRF protection on homepage mutations', async () => {
    mocks.auth.mockResolvedValue({ userId: 'user_1' })
    const res = await proxy(new NextRequest('https://nexaafriqa.com/api/homepage', {
      method: 'POST', headers: { origin: 'https://untrusted.example' },
    }), {} as any)
    if (!(res instanceof Response)) throw new Error('Expected a proxy response')
    expect(mocks.clerk).toHaveBeenCalled()
    expect(res.status).toBe(403)
  })
  it('still redirects signed-out users from protected pages', async () => {
    const res = await proxy(new NextRequest('https://nexaafriqa.com/store'), {} as any)
    if (!(res instanceof Response)) throw new Error('Expected a proxy response')
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toContain('/sign-in')
  })
})
