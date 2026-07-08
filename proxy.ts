import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import logger from './lib/logger'

const ALLOWED_ORIGINS = [
  process.env.NEXT_PUBLIC_SITE_URL || 'https://nexamarketplace-main.vercel.app',
  'http://localhost:3000',
  'http://localhost:3001',
]

function getHostname(origin: string): string {
  try { return new URL(origin).hostname } catch { return origin.replace(/^https?:\/\//, '').split(':')[0] }
}

function setCorsHeaders(res: NextResponse, origin: string | null) {
  if (!origin) return
  const allowed = ALLOWED_ORIGINS.some((o) => {
    const host = getHostname(o)
    return origin === o || getHostname(origin) === host || getHostname(origin).endsWith(`.${host}`)
  })
  if (allowed) {
    res.headers.set('Access-Control-Allow-Origin', origin)
    res.headers.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS')
    res.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-CSRF-Token, X-Requested-With')
    res.headers.set('Access-Control-Allow-Credentials', 'true')
  }
}

const isProtectedPage = createRouteMatcher([
  '/admin(.*)',
  '/store(.*)',
  '/orders(.*)',
  '/cart(.*)',
])

const isApiRoute = createRouteMatcher([
  '/api/store(.*)',
  '/api/user(.*)',
  '/api/order(.*)',
  '/api/rating(.*)',
])

const CSRF_PROTECTED_METHODS = ['POST', 'PATCH', 'PUT', 'DELETE']

export const config = {
  matcher: ["/((?!.*\\.[a-zA-Z0-9]+$).*)", "/api/:path*"],
}

function validateCsrfToken(req: any) {
  const headerToken = req.headers.get('x-csrf-token');
  const formToken = req.headers.get('x-csrf-token-form');
  const csrfToken = headerToken || formToken;
  const csrfSecret = process.env.CSRF_SECRET || '';

  // If a CSRF token is provided, it must match the configured secret.
  if (csrfToken && csrfSecret && csrfToken === csrfSecret) {
    return true;
  }

  // Fallback: allow same-origin browser requests only when Origin or Referer is from our own origin.
  const origin = req.headers.get('origin') || '';
  const referer = req.headers.get('referer') || '';
  const requestOrigin = req.nextUrl?.origin || '';
  if (origin && origin === requestOrigin) return true;
  if (referer && referer.startsWith(requestOrigin)) return true;

  return false;
}

function buildCsp() {
  const isDev = process.env.NODE_ENV === 'development';

  if (isDev) {
    return [
      "default-src 'self'",
      "script-src 'self' 'unsafe-eval' 'unsafe-inline' https:",
      "worker-src 'self' blob:",
      "style-src 'self' 'unsafe-inline' https:",
      "img-src 'self' data: https: blob:",
      "font-src 'self' data: https:",
      "connect-src 'self' https: wss:",
      "frame-src 'self' https:"
    ].join('; ');
  }

  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://clerk.accounts.dev https://*.clerk.accounts.dev https://*.clerk.com https://*.clerkusercontent.com https://*.vercel.com https://*.vercel.app",
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://*.googleapis.com",
    "img-src 'self' data: https: blob:",
    "font-src 'self' data: https:",
    "connect-src 'self' https://clerk.accounts.dev https://*.clerk.accounts.dev https://*.clerk.com https://*.clerkusercontent.com https://clerk-telemetry.com https://*.clerk-telemetry.com https://*.vercel.com https://*.vercel.app wss:",
    "frame-src 'self' https://clerk.accounts.dev https://*.clerk.accounts.dev https://*.clerk.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://*.clerk.accounts.dev"
  ].join('; ');
}

export default clerkMiddleware(async (auth, req) => {
  const { userId } = await auth()

  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    const origin = req.headers.get('origin')
    const res = NextResponse.next()
    setCorsHeaders(res, origin)
    return new Response(null, { status: 204, headers: Object.fromEntries(res.headers.entries()) })
  }

  // Log incoming requests for easier debugging of 404s (e.g., /rentals)
  try {
    logger.info({ path: req.nextUrl?.pathname, method: req.method, userId }, 'proxy: incoming request')
  } catch (e) {
    // ignore logging errors
  }
  const csp = buildCsp()
  const requestId = crypto.randomUUID();

  // Enforce request body size limits to prevent large payload attacks
  try {
    const MAX_BODY_BYTES = Number(process.env.MAX_BODY_BYTES) || 50 * 1024 * 1024; // 50MB default
    const contentLength = req.headers.get('content-length');
    if (contentLength && Number(contentLength) > MAX_BODY_BYTES) {
    logger.warn({ path: req.nextUrl.pathname, contentLength, requestId }, 'Payload too large');
    const res = NextResponse.json({ error: 'Payload too large' }, { status: 413 });
    setCorsHeaders(res, req.headers.get('origin'));
    return res;
    }
  } catch (e) {
    // If header parsing fails, continue but log warning
    logger.warn({ err: e }, 'Failed to validate content-length header');
  }

  if (isApiRoute(req) && CSRF_PROTECTED_METHODS.includes(req.method)) {
    const publicSafeEndpoints = ['/api/stkpush', '/api/mpesa-callback'];
    const shouldSkipCsrf = !userId || publicSafeEndpoints.some(e => req.nextUrl.pathname.includes(e));

    if (!shouldSkipCsrf && !validateCsrfToken(req)) {
    logger.warn({ method: req.method, path: req.nextUrl.pathname, requestId }, '🚨 CSRF violation attempt');
    const res = NextResponse.json(
      { error: 'CSRF token validation failed' },
      { status: 403 }
    );
    setCorsHeaders(res, req.headers.get('origin'));
    return res;
    }
  }

  const response = NextResponse.next()

  response.headers.set('Content-Security-Policy', csp)
  response.headers.set('X-Request-Id', requestId)

  if (isApiRoute(req)) {
    // Global API rate limiting (per IP). Uses Redis limiter which fails-closed by design.
    try {
      const ip = req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || 'global';
      // Allow higher limit for health checks and static safe endpoints
      const publicSafePaths = ['/api/health', '/api/mpesa-callback'];
      const isSafe = publicSafePaths.some(p => req.nextUrl.pathname.includes(p));
      const maxRequests = isSafe ? 500 : 200; // per minute
      const windowMs = 60 * 1000;
      const { checkRateLimit } = await import('./lib/redisRateLimiter');
      const rl = await checkRateLimit(`global:${ip}`, maxRequests, windowMs);
  if (!rl.allowed) {
    logger.warn({ path: req.nextUrl.pathname, ip, requestId, rl }, 'Rate limited');
    const res = NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    setCorsHeaders(res, req.headers.get('origin'));
    if (res.headers.get('Access-Control-Allow-Origin')) {
      res.headers.set('Vary', 'Origin');
    }
    return res;
  }
    } catch (e) {
      // If rate limiter module fails to import or Redis unavailable, fail-closed by default handled inside limiter
      logger.warn({ err: e, requestId }, 'Rate limiter check failed');
    }

    return response
  }

  if (isProtectedPage(req) && !userId) {
    return NextResponse.redirect(new URL('/', req.url))
  }

  if (req.nextUrl.pathname.startsWith('/api')) {
    setCorsHeaders(response, req.headers.get('origin'))
  }

  if (userId && req.nextUrl.pathname.startsWith('/api')) {
    try {
      const { authSeller } = await import('./middlewares/authSeller')
      const storeId = await authSeller(userId)
      if (storeId) {
        response.headers.set('X-Store-Id', storeId)
      }
    } catch (e) {
      // ignore optional middleware errors
    }
  }

  return response
})
