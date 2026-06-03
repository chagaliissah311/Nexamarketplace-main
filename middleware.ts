import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';

const isAdminRoute = createRouteMatcher(['/admin(.*)']);
const isVendorRoute = createRouteMatcher(['/store(.*)']);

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

    // Protect admin routes - require authenticated user
    // Client-side will verify actual admin role
    if (isAdminRoute(req) && !userId) {
        return NextResponse.redirect(new URL('/', req.url));
    }

    // Protect vendor routes - require authenticated user
    // Client-side will verify store approval
    if (isVendorRoute(req) && !userId) {
        return NextResponse.redirect(new URL('/', req.url));
    }
});

export default handler;