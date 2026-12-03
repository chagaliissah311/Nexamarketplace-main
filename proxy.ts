import { clerkMiddleware, type ClerkMiddlewareAuth } from '@clerk/nextjs/server'
import { NextResponse, type NextRequest, type NextFetchEvent } from 'next/server'
import logger from './lib/logger'
import { checkRateLimit } from '@/lib/redisRateLimiter'
import { buildCsp } from '@/lib/contentSecurityPolicy'

const ALLOWED_ORIGINS = [
  process.env.NEXT_PUBLIC_SITE_URL || 'https://nexamarketplace-main.vercel.app',
  'https://nexaafriqa.com',
  'https://www.nexaafriqa.com',
  'http://localhost:3000',
  'http://localhost:3001',
]

function getHostname(origin: string): string {
  try { return new URL(origin).hostname } catch { return origin.replace(/^https?:\/\//, '').split(':')[0] }
}

function setCorsHeaders(res: NextResponse, origin: string | null) {
  res.headers.append('Vary', 'Origin')
  if (!origin) return
  const allowed = isAllowedOrigin(origin)
  if (allowed) {
    res.headers.set('Access-Control-Allow-Origin', origin)
    res.headers.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS')
    res.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-CSRF-Token, X-Requested-With')
    res.headers.set('Access-Control-Allow-Credentials', 'true')
  }
}

function isAllowedOrigin(origin: string) {
  return ALLOWED_ORIGINS.some((o) => {
    const host = getHostname(o)
    return origin === o || getHostname(origin) === host || getHostname(origin).endsWith(`.${host}`)
  })
}

function matchesPrefix(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

export function isProtectedPagePath(pathname: string) {
  return [
    '/admin',
    '/fundraising-admin',
    '/store',
    '/orders',
    '/cart',
  ].some((prefix) => matchesPrefix(pathname, prefix))
}

export function isApiRoutePath(pathname: string) {
  return matchesPrefix(pathname, '/api')
}

const CSRF_PROTECTED_METHODS = ['POST', 'PATCH', 'PUT', 'DELETE']
const GLOBAL_RATE_LIMIT_EXEMPT_PATHS = [
  '/api/health',
  '/api/status',
  '/api/metrics',
  '/api/mpesa-callback',
  '/api/pesapal/callback',
  '/api/physical-tickets/payhero/callback',
  '/api/webhooks',
  '/api/inngest',
]

function isGlobalRateLimitExempt(pathname: string) {
  return GLOBAL_RATE_LIMIT_EXEMPT_PATHS.some((prefix) => matchesPrefix(pathname, prefix))
}

function getClientIp(req: NextRequest): string {
  return (
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-real-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  )
}

export const config = {
  matcher: ["/((?!.*\\.[a-zA-Z0-9]+$).*)", "/api/:path*"],
}

function validateCsrfToken(req: NextRequest) {
  const headerToken = req.headers.get('x-csrf-token')
  const formToken = req.headers.get('x-csrf-token-form')
  const csrfToken = headerToken || formToken
  const csrfSecret = process.env.CSRF_SECRET || ''

  if (csrfToken && csrfSecret && csrfToken === csrfSecret) {
    return true
  }

  const origin = req.headers.get('origin') || ''
  const referer = req.headers.get('referer') || ''
  const requestOrigin = req.nextUrl?.origin || ''
  if (origin && origin === requestOrigin) return true
  if (origin && isAllowedOrigin(origin)) return true
  try {
    if (referer && (new URL(referer).origin === requestOrigin || isAllowedOrigin(new URL(referer).origin))) return true
  } catch {}
  if (req.headers.get('sec-fetch-site') === 'same-origin') return true

  return false
}

async function proxyHandler(auth: ClerkMiddlewareAuth | null, req: NextRequest) {
  const needsIdentity = isApiRoutePath(req.nextUrl.pathname) || isProtectedPagePath(req.nextUrl.pathname)
  const userId = auth && needsIdentity && req.method !== 'OPTIONS' ? (await auth()).userId : null

  // Preserve links to the former contributor application URL. The application
  // page lives outside the protected contributor layout so unapproved users can
  // access it.
  if (req.nextUrl.pathname === '/contributor/apply') {
    return NextResponse.redirect(new URL('/join-contributor', req.url))
  }

  if (req.method === 'OPTIONS') {
    const origin = req.headers.get('origin')
    const res = NextResponse.next()
    setCorsHeaders(res, origin)
    return new Response(null, { status: 204, headers: Object.fromEntries(res.headers.entries()) })
  }

  try {
    logger.debug({ path: req.nextUrl?.pathname, method: req.method, userId }, 'proxy: incoming request')
  } catch {
    // ignore logging errors
  }

  const csp = buildCsp()
  const requestId = crypto.randomUUID()

  try {
    const MAX_BODY_BYTES = Number(process.env.MAX_BODY_BYTES) || 50 * 1024 * 1024
    const contentLength = req.headers.get('content-length')
    if (contentLength && Number(contentLength) > MAX_BODY_BYTES) {
      logger.warn({ path: req.nextUrl.pathname, contentLength, requestId }, 'Payload too large')
      const res = NextResponse.json({ error: 'Payload too large' }, { status: 413 })
      setCorsHeaders(res, req.headers.get('origin'))
      return res
    }
  } catch (e) {
    logger.warn({ err: e }, 'Failed to validate content-length header')
  }

  if (isApiRoutePath(req.nextUrl.pathname) && CSRF_PROTECTED_METHODS.includes(req.method)) {
    const publicSafeEndpoints = [
      '/api/stkpush',
      '/api/mpesa-callback',
      '/api/physical-tickets/public/pay',
      '/api/physical-tickets/payhero/callback',
    ]
    const shouldSkipCsrf = !userId || publicSafeEndpoints.some((e) => req.nextUrl.pathname.includes(e))

    if (!shouldSkipCsrf && !validateCsrfToken(req)) {
      logger.warn({ method: req.method, path: req.nextUrl.pathname, requestId }, '🚨 CSRF violation attempt')
      const res = NextResponse.json(
        { error: 'CSRF token validation failed' },
        { status: 403 }
      )
      setCorsHeaders(res, req.headers.get('origin'))
      return res
    }
  }

  const response = NextResponse.next()

  response.headers.set('Content-Security-Policy', csp)
  response.headers.set('X-Request-Id', requestId)

  if (isApiRoutePath(req.nextUrl.pathname) && !isGlobalRateLimitExempt(req.nextUrl.pathname)) {
    try {
      const ip = getClientIp(req)
      const limit = Number(process.env.RATE_LIMIT_PER_MINUTE) || 120
      const result = await checkRateLimit(`api:${userId || ip}`, limit, 60_000)
      if (!result.allowed) {
        const res = NextResponse.json({ error: 'Too many requests' }, { status: 429 })
        res.headers.set('Retry-After', String(Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000))))
        res.headers.set('X-Request-Id', requestId)
        setCorsHeaders(res, req.headers.get('origin'))
        return res
      }
    } catch (e) {
      logger.error({ err: e }, 'proxy: rate-limit enforcement failed')
    }
  }

  if (isProtectedPagePath(req.nextUrl.pathname) && !userId) {
    const redirectUrl = new URL('/sign-in', req.url)
    redirectUrl.searchParams.set('redirect_url', req.url)
    return NextResponse.redirect(redirectUrl)
  }

  if (req.nextUrl.pathname.startsWith('/api')) {
    setCorsHeaders(response, req.headers.get('origin'))
  }

  return response
}

const hasClerkPublishableKey = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY)

const authenticatedProxy = hasClerkPublishableKey
  ? clerkMiddleware(proxyHandler)
  : process.env.CI === 'true'
    ? (req: NextRequest) => NextResponse.next()
    : (() => {
        throw new Error('Missing NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY')
      })

export default function proxy(req: NextRequest, event: NextFetchEvent) {
  // These exact read endpoints return public data and never consume Clerk auth.
  // Mutations and every other route retain Clerk context and existing checks.
  if (req.nextUrl.pathname === '/t' || req.nextUrl.pathname.startsWith('/t/')) {
    return proxyHandler(null, req)
  }
  if ([
    '/api/physical-tickets/public/pay',
    '/api/physical-tickets/public/status',
    '/api/physical-tickets/payhero/callback',
  ].includes(req.nextUrl.pathname)) {
    return proxyHandler(null, req)
  }
  if (['GET', 'HEAD'].includes(req.method) &&
      ['/api/products', '/api/homepage'].includes(req.nextUrl.pathname)) {
    return proxyHandler(null, req)
  }
  return authenticatedProxy(req, event)
}
