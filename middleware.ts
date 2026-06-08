import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';

const isProtectedPage = createRouteMatcher([
  '/admin(.*)',
  '/store(.*)',
  '/orders(.*)',
  '/cart(.*)',
]);

const isApiRoute = createRouteMatcher([
  '/api/store(.*)',
  '/api/user(.*)',
  '/api/order(.*)',
  '/api/rating(.*)',
]);

export const config = {
  matcher: ["/((?!.*\\.[a-zA-Z0-9]+$).*)", "/api/:path*"],
};

const handler = clerkMiddleware(async (auth, req) => {
  const { userId } = await auth();

  // ── API routes: IMPORTANT — just let them pass ──
  // The route itself will verify admin access
  if (req.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.next();
  }

  // ── Page routes: only check login, not admin role ──
  if (isProtectedPage(req) && !userId) {
    return NextResponse.redirect(new URL('/', req.url));
  }

  return NextResponse.next();
});

export default handler;