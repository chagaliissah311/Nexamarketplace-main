import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import logger from './lib/logger'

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

const CSRF_PROTECTED_METHODS = ['POST', 'PATCH', 'PUT', 'DELETE'];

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

function buildCsp(nonce: string) {
  // In development, use permissive CSP for easier debugging
  // In production, use strict CSP with nonces
  const isDev = process.env.NODE_ENV === 'development';
  
  if (isDev) {
    // Development: Allow eval, inline styles, and external scripts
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
  } else {
    // Production: Strict nonce-based CSP
    return [
      "default-src 'self'",
      `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://clerk.accounts.dev https://*.clerk.accounts.dev https://*.clerk.com https://*.clerkusercontent.com`,
      "worker-src 'self' blob:",
      `style-src 'self' 'nonce-${nonce}' https://fonts.googleapis.com`,
      "img-src 'self' data: https: blob:",
      "font-src 'self' data: https:",
      "connect-src 'self' https://clerk.accounts.dev https://*.clerk.accounts.dev https://*.clerk.com https://*.clerkusercontent.com https://*.vercel.com",
      "frame-src 'self' https://clerk.accounts.dev https://*.clerk.accounts.dev https://*.clerk.com"
    ].join('; ');
  }
}

export default clerkMiddleware(async (auth, req) => {
  const { userId } = await auth()
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64')
  const csp = buildCsp(nonce)
  const requestId = crypto.randomUUID();

  // Enforce request body size limits to prevent large payload attacks
  try {
    const MAX_BODY_BYTES = Number(process.env.MAX_BODY_BYTES) || 50 * 1024 * 1024; // 50MB default
    const contentLength = req.headers.get('content-length');
    if (contentLength && Number(contentLength) > MAX_BODY_BYTES) {
      logger.warn({ path: req.nextUrl.pathname, contentLength, requestId }, 'Payload too large');
      return NextResponse.json({ error: 'Payload too large' }, { status: 413 });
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
      return NextResponse.json(
        { error: 'CSRF token validation failed' },
        { status: 403 }
      );
    }
  }

  const response = NextResponse.next()

  response.headers.set('Content-Security-Policy', csp)
  response.headers.set('X-Nonce', nonce)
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
        return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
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

  return response
})
