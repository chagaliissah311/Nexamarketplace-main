import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'

// Define which routes need protection
const isProtectedPage = createRouteMatcher([
  '/admin(.*)',
  '/store(.*)',
  '/orders(.*)',
  '/cart(.*)',
])

// Define API routes that should just pass through
const isApiRoute = createRouteMatcher([
  '/api/store(.*)',
  '/api/user(.*)',
  '/api/order(.*)',
  '/api/rating(.*)',
])

// Next.js config for matching routes
export const config = {
  matcher: ["/((?!.*\\.[a-zA-Z0-9]+$).*)", "/api/:path*"],
}

// ✅ FIX: Export clerkMiddleware directly as default. 
// Do not wrap it in a custom named proxy function block.
export default clerkMiddleware(async (auth, req) => {
  const { userId } = await auth()

  // API routes: let them pass, route handlers will check access
  if (isApiRoute(req)) {
    return NextResponse.next()
  }

  // Protected pages: require login
  if (isProtectedPage(req) && !userId) {
    return NextResponse.redirect(new URL('/', req.url))
  }

  return NextResponse.next()
})
