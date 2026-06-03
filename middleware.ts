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
    const { userId, sessionClaims } = await auth();

    // Protect admin routes
    if (isAdminRoute(req)) {
        if (!userId) {
            return NextResponse.redirect(new URL('/', req.url));
        }
        // Check public_metadata role from Clerk session
        const publicMetadata = sessionClaims?.publicMetadata as { role?: string } | undefined;
        const clerkRole = publicMetadata?.role?.toUpperCase();
        if (clerkRole !== "ADMIN") {
            return NextResponse.redirect(new URL('/', req.url));
        }
    }

    // Protect vendor routes
    if (isVendorRoute(req)) {
        if (!userId) {
            return NextResponse.redirect(new URL('/', req.url));
        }
    }
});

export default handler;