import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';

const isProtectedRoute = createRouteMatcher([
    '/admin(.*)',
    '/store(.*)',
    '/api/admin(.*)',
    '/api/store(.*)',
    '/api/user(.*)',
    '/api/order(.*)',
    '/api/rating(.*)',
    '/orders(.*)',
    '/cart(.*)'
]);

export const config = {
    matcher: [
        "/api/:path*",
        "/admin/:path*",
        "/store/:path*",
        "/orders/:path*",
        "/cart/:path*",
        "/((?!\\..*[^.])$)[/{slug}"
    ],
};

const handler = clerkMiddleware(async (auth, req) => {
    const { userId } = await auth();

    if (isProtectedRoute(req) && !userId) {
        const isApi = req.nextUrl.pathname.startsWith('/api');
        if (isApi) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }
        return NextResponse.redirect(new URL('/', req.url));
    }
});

export default handler;