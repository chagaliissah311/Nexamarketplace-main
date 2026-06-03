import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';

const isProtectedRoute = createRouteMatcher(['/admin(.*)', '/store(.*)']);

export const config = {
    matcher: [
        "/api/:path*",
        "/admin/:path*",
        "/store/:path*",
        "/((?!\\..*[^.])$)[/{slug}",
        "/(api|trpc)(/.*)"
    ],
};

const handler = clerkMiddleware(async (auth, req) => {
    const { userId } = await auth();

    // Only require authentication for protected routes
    if (isProtectedRoute(req) && !userId) {
        return NextResponse.redirect(new URL('/', req.url));
    }
});

export default handler;